"""Conservative offline extraction. A proposal never creates an event or guesses a date."""
import re
from datetime import date
from .workflow import text

DATE = re.compile(r'(?<!\d)(\d{4})[年/.-](\d{1,2})[月/.-](\d{1,2})日?(?!\d)')
TIME = re.compile(r'(?<!\d)(上午|下午|晚上|中午|早上)?\s*(\d{1,2})[:：](\d{2})(?!\d)')

def extract(raw):
    source=text(raw,'通知',6000)
    if not source: raise ValueError('先粘贴一条通知。')
    warnings=[]; dates=list(DATE.finditer(source)); clocks=list(TIME.finditer(source))
    kinds=[(k,w) for k,w in [('interview','面试'),('test','笔试'),('deadline','截止'),('offer','Offer'),('onboarding','入职')] if w.lower() in source.lower()]
    kind=kinds[0][0] if len(kinds)==1 else ''
    if not kind: warnings.append('请确认日程类型；包含多个安排时请逐项建立。')
    start='';end='';all_day=True
    if len(dates)==1:
        try: start=date(*(int(x) for x in dates[0].groups())).isoformat()
        except ValueError: warnings.append('原文日期无效，请核对。')
    else: warnings.append('未找到唯一的完整年月日；相对日期、缺少年份或多个日期请手动核对。')
    unsafe=bool(re.search(r'待定|另行通知|改期|取消|暂缓|改为|推迟|提前|UTC|GMT|美东|美西|伦敦|纽约|当地时间',source,re.I))
    if unsafe:
        start='';warnings.append('原文含时间变更、取消、待定或其他时区，未自动填入时间。')
    elif start and clocks:
        times=[]
        for c in clocks:
            period,h,m=c.groups();h=int(h);m=int(m)
            # 1-11 without AM/PM is ambiguous in a human notification.
            if m>59 or h>23 or (period and not 1<=h<=12) or (not period and 1<=h<=11) or period=='中午':
                warnings.append('上午／下午或时刻不明确，请手动核对。');times=[];break
            if period in ('下午','晚上') and h<12:h+=12
            if period in ('上午','早上') and h==12:h=0
            times.append(f'{h:02d}:{m:02d}')
        if len(times)==1:
            start+='T'+times[0]+'+08:00';all_day=False
            if kind not in ('deadline','offer'): warnings.append('原文未给出结束时间，请补充后保存。')
        elif len(times)==2 and re.fullmatch(r'\s*[-—–~～至到]\s*',source[clocks[0].end():clocks[1].start()]):
            if times[1]>times[0]:
                end=start+'T'+times[1]+'+08:00';start+='T'+times[0]+'+08:00';all_day=False
            else: warnings.append('结束时刻不晚于开始，可能跨天；请核对。')
        elif times: warnings.append('包含多个时刻，未选择其中一个，请核对。')
    if all_day: warnings.append('具体时刻尚未确认，不参与精确冲突检查。')
    location=re.findall(r'(?:地点|地址|会议入口|会议链接)\s*[:：]\s*([^\n；;]+)',source)
    if len(location)>1: warnings.append('原文有多个地点，请选择本次安排的位置。')
    labels={'interview':'面试','test':'笔试','deadline':'截止时间','offer':'Offer 回复','onboarding':'入职'}
    return {'event':{'title':labels.get(kind,''),'kind':kind,'start':start,'end':end,'allDay':all_day,'location':location[0][:1000] if len(location)==1 else '', 'notes':source},'warnings':warnings,'source':source,'method':'local-rules'}
