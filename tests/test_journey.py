import copy
import tempfile
import unittest
from pathlib import Path
from app.backend.career import CareerStore
from app.backend.seed import initial_state
from app.backend.notification import extract
from app.backend.workflow import record_artifact

class JourneyTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.state=initial_state();self.store=CareerStore(Path(self.temp.name))
        self.job=self.call('upsert',job={'title':'示例产品岗位','company':'示例公司','sourceLabel':'学校资源'})['job']
    def call(self,action,**payload):return self.store.dispatch('/api/career/'+action,payload,self.state)
    def test_progress_unknown_no_reply_and_independent_channels(self):
        self.call('update',id=self.job['id'],status='interview')
        auto=self.call('state')['progress_entries'][0]
        self.assertEqual(auto['occurredAt'],'');self.assertTrue(auto['recordedAt'])
        p=self.call('progress-save',item={'jobId':self.job['id'],'stage':'no_reply','channel':'邮件','occurredAt':'2026-11-20'})['item']
        state=self.call('state');self.assertEqual(state['jobs'][0]['status'],'interview');self.assertEqual(state['jobs'][0]['sourceLabel'],'学校资源')
        self.assertEqual(p['occurredAt'],'2026-11-20')
        p2=self.call('progress-save',item={**p,'notes':'补充备注'})['item']
        self.assertEqual(p2['recordedAt'],p['recordedAt'])
        with self.assertRaises(ValueError):self.call('progress-save',item=p)
        with self.assertRaises(ValueError):self.call('progress-delete',item=p)
        self.call('progress-delete',item=p2)
    def asset_and_material(self):
        a=self.call('asset-save',item={'title':'合成项目','summary':'本人负责需求分析','evidence':'验收记录','version':'v1','url':'https://example.com/v1'})['item']
        m=self.call('checklist-save',item={'jobId':self.job['id'],'assetId':a['id'],'title':a['title'],'version':'v1','url':a['url'],'status':'ready'})['item']
        return a,m
    def test_material_snapshot_is_explicit_immutable_and_idempotent(self):
        a,m=self.asset_and_material();v=self.state['versions'][0]
        art=record_artifact(self.store,self.job,self.state,v,b'%PDF-synthetic','sample.pdf',1)
        req={'jobId':self.job['id'],'artifactId':art['id'],'confirmed':True,'channel':'公司官网','submittedAt':'2026-01-01T10:00:00+08:00','requestId':'journey-test-00001','materialIds':[m['id']],'materialRevisions':{m['id']:m['revision']}}
        with self.assertRaises(ValueError):self.call('submission-confirm',**{**req,'materialRevisions':{m['id']:0}})
        sub=self.call('submission-confirm',**req)['submission']
        self.assertEqual(sub['materialsSnapshot'][0]['version'],'v1')
        self.call('checklist-save',item={**m,'version':'v2','url':'https://example.com/v2'})
        self.assertEqual(self.call('submission-confirm',**req)['submission'],sub)
        with self.assertRaises(ValueError):self.call('submission-confirm',**{**req,'materialIds':[]})
        with self.assertRaises(ValueError):self.call('asset-delete',item=a)
        m2=self.call('state')['job_materials'][0];self.call('checklist-delete',item=m2);self.call('asset-delete',item=a)
        self.assertEqual(self.call('state')['submissions'][0]['materialsSnapshot'][0]['version'],'v1')
        backup=self.call('backup');self.call('import',backup=backup)
        self.assertEqual(self.call('state')['submissions'][0]['materialsSnapshot'],sub['materialsSnapshot'])
    def test_unready_wrong_job_materials_and_invalid_urls_rejected(self):
        a,m=self.asset_and_material();v=self.state['versions'][0]
        art=record_artifact(self.store,self.job,self.state,v,b'%PDF-synthetic','sample.pdf',1)
        self.call('checklist-save',item={**m,'status':'todo'})
        with self.assertRaises(ValueError):self.call('submission-confirm',jobId=self.job['id'],artifactId=art['id'],confirmed=True,channel='邮件',submittedAt='2026-01-01T10:00:00+08:00',requestId='journey-test-00002',materialIds=[m['id']])
        for u in ['javascript:alert(1)','file:///tmp/private','https://user:pass@example.com']:
            with self.assertRaises(ValueError):self.call('asset-save',item={'title':'test','url':u})
        self.assertEqual(self.call('state')['submissions'],[])
    def test_backup_v5_roundtrip_old_backup_and_failed_restore_atomic(self):
        self.asset_and_material();self.call('progress-save',item={'jobId':self.job['id'],'stage':'test','channel':'电话'})
        self.call('event-save',event={'title':'日期待确认','kind':'test','allDay':True,'start':'2026-12-01','jobId':self.job['id']})
        original=self.call('backup');self.assertEqual(original['schemaVersion'],5)
        self.call('import',backup=original)
        for k in ['project_assets','job_materials','progress_entries','events']:self.assertEqual(self.call('backup')[k],original[k])
        for bad in ('jobId','assetId','status'):
            altered=copy.deepcopy(original);altered['job_materials'][0][bad]='missing'
            with self.assertRaises(ValueError):self.call('import',backup=altered)
            self.assertEqual(self.call('backup')['job_materials'],original['job_materials'])
        for version in (1,2,3,4):
            old=copy.deepcopy(original);old['schemaVersion']=version
            for k in ('project_assets','job_materials','progress_entries'):old.pop(k)
            self.call('import',backup=old);self.assertEqual(self.call('state')['project_assets'],[]);self.assertEqual(len(self.call('state')['events']),1)
    def test_disk_snapshot_restores_new_tables(self):
        from scripts.snapshot import snapshot, restore
        self.asset_and_material();self.call('progress-save',item={'jobId':self.job['id'],'stage':'interview'})
        before=self.call('state')
        with tempfile.TemporaryDirectory() as dest:
            root=Path(dest);snap=snapshot(Path(self.temp.name),root/'snapshot')
            restored=restore(snap,root/'restored')
            state=CareerStore(restored/'data').dispatch('/api/career/state',{},self.state)
            for name in ('jobs','project_assets','job_materials','progress_entries'):self.assertEqual(state[name],before[name])

    def test_deleted_job_cleans_own_records_not_projects(self):
        self.asset_and_material();self.call('progress-save',item={'jobId':self.job['id'],'stage':'other'})
        self.call('delete',id=self.job['id']);s=self.call('state')
        self.assertEqual(s['job_materials'],[]);self.assertEqual(s['progress_entries'],[]);self.assertEqual(len(s['project_assets']),1)
    def test_extract_never_writes_events(self):
        result=self.call('notification-extract',text='2026年12月3日 14:00—15:00 面试\n地点：线上会议')
        self.assertEqual(result['event']['start'],'2026-12-03T14:00+08:00');self.assertEqual(result['event']['end'],'2026-12-03T15:00+08:00');self.assertEqual(result['event']['location'],'线上会议')
        self.assertEqual(self.call('state')['events'],[])
    def test_notification_ambiguity_and_invalid_dates(self):
        for text in ['明天下午面试','12月3日14:00面试','2026年12月3日改期到2026年12月5日面试','2026年12月3日 14:00面试取消','2026年2月30日面试','2026年12月3日 14:00纽约时间面试']:
            r=extract(text);self.assertEqual(r['event']['start'],'',text);self.assertTrue(r['warnings'])
        for text in ['2026年12月3日 3:00面试','2026年12月3日 24:00面试','2026年12月3日 14:00或16:00面试']:
            self.assertTrue(extract(text)['event']['allDay'])
        r=extract('2026年12月3日 下午3:00面试');self.assertEqual(r['event']['start'],'2026-12-03T15:00+08:00');self.assertEqual(r['event']['end'],'')
        r=extract('2026年12月3日 18:00截止');self.assertEqual(r['event']['kind'],'deadline');self.assertFalse(r['event']['allDay'])

if __name__=='__main__':unittest.main()
