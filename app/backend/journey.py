"""Local progress evidence, reusable project assets and per-job material checklists."""
import copy
import json
import uuid
from datetime import date, datetime, timezone
from .workflow import text, timestamp, url

STAGES = {'screened':'简历初筛通过','contacted':'HR 建联','test':'笔试','interview':'面试','offer':'收到 Offer','rejected':'招聘方未通过','withdrawn':'本人退出','no_reply':'截至记录时未回复','other':'其他进展','saved':'待研究','archived':'已归档'}
TABLES = ('progress_entries', 'project_assets', 'job_materials')

def setup(db):
    db.executescript('''
    CREATE TABLE IF NOT EXISTS progress_entries (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS project_assets (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS job_materials (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    ''')

def data(db):
    return {name:[json.loads(r[0]) for r in db.execute('SELECT data FROM '+name+' ORDER BY rowid')] for name in TABLES}

def validate(raw, table):
    if not isinstance(raw,dict): raise ValueError('记录格式不正确。')
    fields = {'id':80}
    if table=='progress_entries': fields.update(jobId=720,stage=30,label=200,occurredAt=80,channel=100,notes=3000,recordedAt=80)
    if table=='project_assets': fields.update(title=200,summary=6000,evidence=3000,version=200,url=3000)
    if table=='job_materials': fields.update(jobId=720,assetId=80,title=200,version=200,url=3000,notes=3000,status=20)
    item={k:text(raw.get(k,''),k,n) for k,n in fields.items()}
    item['id']=item['id'] or uuid.uuid4().hex
    revision=raw.get('revision',0)
    if type(revision) is not int or revision<0: raise ValueError('记录版本无效。')
    item['revision']=revision
    if table=='progress_entries':
        if item['stage'] not in STAGES: raise ValueError('请选择有效的进展类型。')
        if item['occurredAt']:
            if len(item['occurredAt'])==10:
                if date.fromisoformat(item['occurredAt']).isoformat()!=item['occurredAt']: raise ValueError('日期格式不正确。')
            else: item['occurredAt']=timestamp(item['occurredAt'])
        if item['recordedAt']: item['recordedAt']=timestamp(item['recordedAt'])
    else:
        if not item['title']: raise ValueError('请填写项目或材料名称。')
        item['url']=url(item['url'])
        if table=='job_materials' and item['status'] not in ('todo','ready'): raise ValueError('材料状态请选择待准备或已准备。')
    return item

def validate_backup(backup, job_ids):
    result={}
    for table in TABLES:
        values=backup.get(table,[])
        if not isinstance(values,list) or len(values)>10000: raise ValueError('进展或材料备份格式不正确。')
        clean=[];ids=set()
        for raw in values:
            item=validate(raw,table)
            if not raw.get('id') or item['id'] in ids: raise ValueError('进展或材料编号缺失、重复。')
            if 'jobId' in item and item['jobId'] not in job_ids: raise ValueError('记录关联的机会不存在。')
            ids.add(item['id']);clean.append(item)
        result[table]=clean
    assets={a['id'] for a in result['project_assets']}
    if any(m['assetId'] and m['assetId'] not in assets for m in result['job_materials']): raise ValueError('材料关联的项目成果不存在。')
    return result

def restore(db, values):
    for table in TABLES:
        db.execute('DELETE FROM '+table)
        for item in values[table]: db.execute('INSERT INTO '+table+' VALUES (?,?)',(item['id'],json.dumps(item,ensure_ascii=False)))

def selected_materials(db, job_id, ids, revisions=None):
    if not isinstance(ids,list) or len(ids)>100 or any(not isinstance(x,str) for x in ids) or len(set(ids))!=len(ids): raise ValueError('请选择实际提交的材料。')
    if ids and not isinstance(revisions,dict): raise ValueError('材料版本待核对，请刷新后重新选择实际提交的材料。')
    rows={x['id']:x for x in data(db)['job_materials']}
    result=[]
    for ident in ids:
        m=rows.get(ident)
        if not m or m['jobId']!=job_id or m['status']!='ready': raise ValueError('所选材料不属于该机会，或还未准备好。请刷新后核对。')
        if type(revisions.get(ident)) is not int or revisions[ident]!=m['revision']: raise ValueError('材料已在其他窗口修改，请刷新并核对实际提交的版本。')
        result.append(copy.deepcopy(m))
    return result

def validate_snapshot(value,job_id):
    if not isinstance(value,list) or len(value)>100: raise ValueError('提交材料留档格式无效。')
    result=[];ids=set()
    for raw in value:
        m=validate(raw,'job_materials')
        if not raw.get('id') or m['id'] in ids or m['jobId']!=job_id or m['status']!='ready': raise ValueError('提交材料留档关联无效。')
        ids.add(m['id']);result.append(m)
    return result

def dispatch(store, db, action, payload, state):
    table={'progress':'progress_entries','asset':'project_assets','checklist':'job_materials'}[action.split('-')[0]]
    raw=payload.get('item',{})
    item=validate(raw,table)
    db.execute('BEGIN IMMEDIATE')
    old=db.execute('SELECT data FROM '+table+' WHERE id=?',(item['id'],)).fetchone()
    old=json.loads(old[0]) if old else None
    if (old and old['revision']!=item['revision']) or (not old and item['revision']): raise ValueError('记录已在其他窗口修改或删除，请刷新后核对；当前输入仍保留。')
    if action.endswith('-delete'):
        if not old: raise ValueError('记录已经删除。')
        if table=='project_assets' and any(m['assetId']==item['id'] for m in data(db)['job_materials']): raise ValueError('这个项目仍被材料清单引用，请先移除关联材料。')
        db.execute('DELETE FROM '+table+' WHERE id=?',(item['id'],))
    else:
        if 'jobId' in item: store._get_job(db,item['jobId'])
        if old and 'jobId' in item and old['jobId']!=item['jobId']: raise ValueError('不能移动已保存记录的关联机会。')
        if table=='job_materials' and item['assetId'] and not db.execute('SELECT 1 FROM project_assets WHERE id=?',(item['assetId'],)).fetchone(): raise ValueError('所选项目已不存在。')
        if not old and db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]>=10000: raise ValueError('记录已达到10000条，请先备份整理。')
        if table=='progress_entries': item['recordedAt']=old['recordedAt'] if old else datetime.now(timezone.utc).isoformat(timespec='seconds')
        item['revision']+=1
        db.execute('INSERT INTO '+table+' VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',(item['id'],json.dumps(item,ensure_ascii=False)))
    return {'item':item,**data(db)}


def record_status(db, job_id, status):
    # The moment of entry is known; the actual recruitment event time is not.
    item=validate({'jobId':job_id,'stage':status,'notes':'更新当前状态时记录；实际发生时间待补充。','recordedAt':datetime.now(timezone.utc).isoformat(timespec='seconds')},'progress_entries')
    item['revision']=1
    db.execute('INSERT INTO progress_entries VALUES (?,?)',(item['id'],json.dumps(item,ensure_ascii=False)))
