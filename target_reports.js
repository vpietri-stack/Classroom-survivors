/* Admin target exports: review and forward one class at a time. */
let targetReportState = {groups:[],index:0,generatedAt:'',busy:false,run:0};
function reportElement(id) {return document.getElementById(id);}
function reportStatus(text) {reportElement('targetReportStatus').textContent=text;}
function openTargetReports(period = false) {
    if (!isAdmin) return;
    if (!reportElement('targetReportsModal')) {
        const modal=document.createElement('div');
        modal.id='targetReportsModal'; modal.className='modal-overlay hidden';
        modal.innerHTML=`<section class="modal-box report-modal" role="dialog" aria-modal="true" aria-labelledby="targetReportTitle">
            <div class="modal-header"><h2 id="targetReportTitle">Export Target Reports</h2><button class="modal-close" onclick="closeTargetReports()" aria-label="Close target reports">×</button></div>
            <div class="report-body"><div class="report-toolbar"><label>Teacher <select id="targetReportTeacher" class="filter-select" onchange="clearTargetReports()"></select></label><button id="generateTargetReports" class="dash-action-btn primary" onclick="generateTargetReports()">Generate reports</button><button id="downloadTargetReports" class="dash-action-btn" onclick="downloadTargetReports()" disabled>Download all (ZIP)</button></div>
            <div id="periodReportDates" class="report-toolbar hidden">
                <label>Month <input id="periodReportMonth" type="month" onchange="setPeriodReportMonth()" class="filter-select"></label>
                <label>From <input id="periodReportFrom" type="date" onchange="editPeriodReportDates()" class="filter-select"></label>
                <label>To <input id="periodReportTo" type="date" onchange="editPeriodReportDates()" class="filter-select"></label>
            </div>
            <p id="targetReportIntro"></p>
            <p id="targetReportStatus" role="status" aria-live="polite"></p>
            <div id="targetReportPreview" class="hidden"><div class="report-navigation"><button id="previousTargetReport" class="dash-action-btn" onclick="moveTargetReport(-1)">← Previous group</button><label>Group <select id="targetReportGroup" class="filter-select" onchange="selectTargetReport(this.value)"></select></label><button id="nextTargetReport" class="dash-action-btn" onclick="moveTargetReport(1)">Next group →</button></div>
                <h3 id="targetReportGroupTitle"></h3><div class="report-columns"><div><div class="report-image-wrap"><canvas id="targetReportCanvas" aria-label="Group target report image"></canvas></div><div class="report-actions"><button class="dash-action-btn primary" onclick="copyTargetReportImage()">Copy Image</button><button class="dash-action-btn" onclick="downloadTargetReportImage()">Download PNG</button></div></div>
                <div><label for="targetReportMessage">WeChat message · editable before copying</label><textarea id="targetReportMessage" rows="14"></textarea><div class="report-actions"><button class="dash-action-btn primary" onclick="copyTargetReportMessage()">Copy Message</button><button class="dash-action-btn" onclick="downloadTargetReportMessage()">Download text</button></div></div></div>
                <p class="report-help" id="targetReportHelp"></p>
            </div></div></section>`;
        document.body.appendChild(modal);
    }
    targetReportState.period=period;
    reportElement('targetReportTitle').textContent=period?'Export Period Reports':'Export Target Reports';
    reportElement('periodReportDates').classList.toggle('hidden',!period);
    reportElement('targetReportIntro').textContent=period
        ? 'Pick a month or enter a date range. Attendance is per student in each group. Practice ranks are across the selected teacher.'
        : 'Fresh target data for all this teacher’s groups. Copy the image and message into WeChat.';
    reportElement('targetReportHelp').textContent=period
        ? 'Cancelled and unmarked classes are excluded. Dates use Beijing time.'
        : 'Different target periods are listed separately. Groups without a class time appear as “Unassigned class”.';
    if (period) {
        reportElement('periodReportMonth').value=ClassCalendarCore.beijingDate(Date.now()).slice(0,7);
        setPeriodReportMonth();
    }
    const select=reportElement('targetReportTeacher'); select.replaceChildren();
    select.add(new Option('Select a teacher',''));
    [...new Set(allStudents.flatMap(s=>ClassCalendarCore.memberships(s).map(g=>g.teacher)).filter(Boolean))].sort().forEach(t=>select.add(new Option(t,t)));
    select.value=reportElement('filterTeacher').value;
    reportElement('targetReportsModal').classList.remove('hidden'); clearTargetReports();
    select.focus();
}
function editPeriodReportDates() {
    reportElement('periodReportMonth').value='';
    clearTargetReports();
}
function setPeriodReportMonth() {
    const month=reportElement('periodReportMonth').value;
    if (!month) return;
    const [year,number]=month.split('-').map(Number);
    reportElement('periodReportFrom').value=month+'-01';
    reportElement('periodReportTo').value=month+'-'+new Date(Date.UTC(year,number,0)).getUTCDate();
    clearTargetReports();
}
function closeTargetReports() {targetReportState.run++; targetReportState.busy=false;reportElement('targetReportsModal').classList.add('hidden');}
function clearTargetReports() {
    targetReportState.run++;targetReportState.groups=[]; targetReportState.busy=false;
    reportElement('generateTargetReports').disabled=false;
    reportElement('generateTargetReports').textContent='Generate reports';
    reportElement('targetReportPreview').classList.add('hidden');reportElement('downloadTargetReports').disabled=true;
    reportStatus('Select a teacher and generate reports.');
}
async function generateTargetReports() {
    if (targetReportState.busy) return;
    const teacher=reportElement('targetReportTeacher').value;
    if (!teacher) return reportStatus('Select a teacher first.');
    const params=new URLSearchParams({teacher});
    const period=targetReportState.period;
    if (period) {
        const from=reportElement('periodReportFrom').value, to=reportElement('periodReportTo').value;
        if (!from || !to || from>to) return reportStatus('Choose a valid start and end date.');
        params.set('from',from);
        params.set('to',to);
    }
    clearTargetReports(); const run=targetReportState.run;
    targetReportState.busy=true;const button=reportElement('generateTargetReports');button.disabled=true;button.textContent='Generating…';
    reportStatus('Loading reports…');
    try {
        const res=await apiFetch(`${API_BASE}/getTargetReports?${params}`,{cache:'no-store'});
        const data=await res.json();if (!res.ok) throw new Error(data.error || 'Could not generate reports.');
        if (run!==targetReportState.run) return;
        if (period && !data.from) throw new Error('Period reports are still deploying. Please retry shortly.');
        for (const update of data.progressUpdates || []) {
            const student = allStudents.find(s => s.id === update.id);
            if (!student) continue;
            const progress = new Map((student._groupProgress || []).map(p=>[p.key,p]));
            update.groupProgress.forEach(p=>progress.set(p.key,p)); student._groupProgress=[...progress.values()];
        }
        if (!period) applyFilters();
        targetReportState.groups=data.groups.map(g=>period
            ? {...g, from:data.from, to:data.to, rankedStudents:data.rankedStudents, lastRank:data.lastRank}
            : {...g,generatedAt:data.generatedAt,closing:TargetReportsCore.pickClosing()});
        targetReportState.generatedAt=data.generatedAt;targetReportState.index=0;
        if (!data.groups.length) return reportStatus('No student groups found for this teacher.');
        const select=reportElement('targetReportGroup');select.replaceChildren();
        data.groups.forEach((g,i)=>select.add(new Option(g.classTime || 'Unassigned class',String(i))));
        reportElement('targetReportPreview').classList.remove('hidden');reportElement('downloadTargetReports').disabled=false;
        renderTargetReport();
        reportStatus(`${data.groups.length} groups ready · Updated ${new Date(data.generatedAt).toLocaleString('en-GB',{timeZone:'Asia/Shanghai'})} (Beijing time)`);
    } catch(err) {if(run===targetReportState.run) reportStatus(err.message);}
    finally {if(run===targetReportState.run) {targetReportState.busy=false;button.disabled=false;button.textContent='Generate reports';}}
}
function selectTargetReport(index) {saveTargetReportMessage();targetReportState.index=Number(index);renderTargetReport();}
function moveTargetReport(delta) {selectTargetReport(targetReportState.index+delta);}
function saveTargetReportMessage() {const g=targetReportState.groups[targetReportState.index];if(g) g.draftMessage=reportElement('targetReportMessage').value;}
function renderTargetReport() {
    const {groups,index}=targetReportState,g=groups[index];if(!g) return;
    reportElement('targetReportGroup').value=String(index);
    reportElement('targetReportGroupTitle').textContent=`${g.teacher} · ${g.classTime || 'Unassigned class'} · Group ${index+1} of ${groups.length}`;
    reportElement('previousTargetReport').disabled=index===0;reportElement('nextTargetReport').disabled=index===groups.length-1;
    reportElement('targetReportMessage').value=g.draftMessage ?? reportMessage(g);
    drawTargetReport(reportElement('targetReportCanvas'),g);
}
function drawTargetReport(canvas,group) {
    if (group.from) return drawPeriodReport(canvas,group);
    const width=1100, rowHeight=76, header=106, footer=92, height=header+group.rows.length*rowHeight+footer;
    const palette={green:{text:'#65d99b',tint:'#1b2c29',badge:'#24463a'},yellow:{text:'#f2d267',tint:'#302d23',badge:'#4a4127'},orange:{text:'#ff9565',tint:'#332825',badge:'#50352b'},red:{text:'#ff777f',tint:'#32242b',badge:'#4e2b36'},unset:{text:'#a5adbd',tint:'#1c1f2b',badge:'#303547'}};
    const snapshot=Date.parse(group.generatedAt || targetReportState.generatedAt);
    canvas.width=width*2;canvas.height=height*2;const ctx=canvas.getContext('2d');ctx.scale(2,2);
    ctx.fillStyle='#191c27';ctx.fillRect(0,0,width,height);
    ctx.font='600 22px Inter, Arial, sans-serif';ctx.fillStyle='#e7e9f2';ctx.fillText(`${group.teacher} · ${group.classTime || 'Unassigned class'}`,26,36);
    ctx.fillStyle='#212537';ctx.fillRect(0,54,width,52);ctx.fillStyle='#94a3bc';ctx.font='600 16px Inter, Arial, sans-serif';
    const columns=[26,325,450,620,765];['STUDENT','TEACHER','CLASS TIME','TARGET','PERIOD'].forEach((label,i)=>ctx.fillText(label,columns[i],86));
    function fit(text,x,y,maxWidth) {let size=19;do {ctx.font=`500 ${size}px Inter, Arial, sans-serif`;if(ctx.measureText(text).width<=maxWidth) break;} while(--size>11);ctx.fillText(text,x,y,maxWidth);}
    group.rows.forEach((r,i)=>{
        const pace=TargetReportsCore.pace(r,snapshot),colour=palette[pace.band];
        const top=header+i*rowHeight,y=top+44;ctx.fillStyle=colour.tint;ctx.fillRect(0,top,width,rowHeight);
        ctx.fillStyle=colour.text;ctx.fillRect(0,top,5,rowHeight);
        ctx.strokeStyle='#303547';ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(width,top);ctx.stroke();
        ctx.fillStyle='#ececf5';ctx.font='26px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        // Avatar values are text only; never fetch arbitrary student-provided URLs.
        const avatar=(r.avatar || '👤');ctx.fillText(avatar.length<=12 && !avatar.includes('<') ? avatar : '👤',26,y);
        ctx.fillStyle=colour.text;fit(r.name,73,y,235);ctx.fillStyle='#ececf5';fit(r.teacher,325,y,112);fit(r.classTime || '—',450,y,155);
        ctx.fillStyle=colour.badge;ctx.fillRect(612,top+13,128,52);ctx.fillStyle=colour.text;fit(r.goal===null?'—':`${r.completed}/${r.goal}`,627,top+35,108);
        ctx.font='500 14px Inter, Arial, sans-serif';
        const paceLabel=pace.complete?'已完成':pace.overdue?'已到期':pace.perDay===null?'未设置目标':`${pace.perDay<0.01?'<0.01':'≈'+pace.perDay.toFixed(2)} /day`;
        ctx.fillText(paceLabel,627,top+56,108);
        ctx.fillStyle='#e2e5ef';fit(r.startTime?TargetReportsCore.date(r.startTime)+' →':'No target',765,top+32,300);
        if(r.endTime) fit(TargetReportsCore.date(r.endTime),765,top+57,300);
    });
    const bottom=header+group.rows.length*rowHeight;
    ctx.fillStyle='#191c27';ctx.fillRect(0,bottom,width,footer);ctx.fillStyle='#c0c8d7';ctx.font='500 16px Inter, Arial, sans-serif';ctx.fillText('每天还需练习（次/天）：',26,bottom+32);
    ['green','yellow','orange','red'].forEach((band,i)=>{const x=250+i*192;ctx.fillStyle=palette[band].text;ctx.fillRect(x,bottom+18,14,14);ctx.fillText(['< 1','1 – 2','> 2 – 3','> 3'][i],x+24,bottom+32);});
    ctx.fillStyle='#94a3bc';ctx.font='500 15px Inter, Arial, sans-serif';ctx.fillText('已完成：绿色 · 未完成且已到期：红色 · 未设置目标：灰色',26,bottom+66);
    return canvas;
}
function periodReportTitle(group) {
    const slot=ClassCalendarCore.parseClassTime(group.classTime);
    const className=slot
        ? `周${'日一二三四五六'[slot.day]} ${String(slot.hour).padStart(2,'0')}:${String(slot.minute).padStart(2,'0')}`
        : group.classTime || '未分班';
    return `BanBan 出勤与练习报告 · ${group.teacher} · ${className}`;
}
function attendanceLabel(row) {
    if (!row.classes) return '暂无记录';
    const rate=Number((row.attended*100/row.classes).toFixed(2));
    return `${rate}%（${row.attended}/${row.classes} 节）`;
}
function reportMessage(group) {
    if (!group.from) return TargetReportsCore.message(group);
    return [periodReportTitle(group), `${group.from} 至 ${group.to}`, '',
        ...group.rows.map(row=>`${row.name}｜出勤 ${attendanceLabel(row)}｜练习 ${row.sessions} 次｜老师名下排名 第 ${row.rank}/${group.rankedStudents} 名`)].join('\n');
}
function drawPeriodReport(canvas, group) {
    const width=880, top=146, rowHeight=56, height=top+group.rows.length*rowHeight+24;
    canvas.width=width*2;
    canvas.height=height*2;
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    ctx.fillStyle='#191c27';
    ctx.fillRect(0,0,width,height);
    const columns=[28,292,526,680];
    const paint=(text,x,y,colour='#edf0f7',size=21,maxWidth=220)=>{
        ctx.fillStyle=colour;
        ctx.font=`600 ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
        ctx.fillText(text,x,y,maxWidth);
    };
    const gold=ctx.createLinearGradient(0,-12,118,12);
    ['#ce8b17','#fff1a3','#ffce46','#fff2b2','#df9e25'].forEach((colour,i)=>gold.addColorStop(i/4,colour));
    paint(periodReportTitle(group),28,43,'#edf0f7',26,824);
    paint(`${group.from} 至 ${group.to}`,28,76,'#bac4db',18,824);
    ctx.fillStyle='#252a3d';
    ctx.fillRect(0,100,width,46);
    ['学生','出勤率','练习次数','老师名下排名'].forEach((label,i)=>paint(label,columns[i],130,'#cad3e6',18,172));
    group.rows.forEach((row,i)=>{
        const y=top+i*rowHeight;
        ctx.fillStyle=i%2 ? '#212536' : '#191c27';
        ctx.fillRect(0,y,width,rowHeight);
        const rate=row.attended/row.classes;
        const attendanceColour=!row.classes?'#adb6cc':rate===1?gold:rate>=.9?'#63efa2':rate>=.8?'#ffdb65':'#ff747f';
        const percentile=group.lastRank<=4 ? 1 : Math.max(0,(row.rank-4)/(group.lastRank-4));
        const rankColour=row.rank<=3 ? gold : `hsl(${120*(1-percentile)} 78% ${65-20*percentile}%)`;
        paint(row.name,columns[0],y+35,'#edf0f7',21,245);
        paint(attendanceLabel(row),columns[1],y+35,attendanceColour);
        paint(`${row.sessions} 次`,columns[2],y+35,rankColour);
        paint(`第 ${row.rank}/${group.rankedStudents} 名`,columns[3],y+35,rankColour,21,172);
    });
    return canvas;
}
function targetReportFilename(group) {
    const date=group.from ? `period-${group.from}-${group.to}` : ClassCalendarCore.beijingDate(targetReportState.generatedAt);
    return `${group.teacher}-${group.classTime || 'unassigned'}-${date}`.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-');
}
function targetReportBlob(canvas) {return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Could not create report image.')),'image/png'));}
function downloadReportBlob(blob,name) {const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function copyTargetReportImage() {
    try {
        if(!navigator.clipboard?.write || typeof ClipboardItem==='undefined') throw new Error('Image copying is unavailable. Use Download PNG, then attach it in WeChat.');
        await navigator.clipboard.write([new ClipboardItem({'image/png':targetReportBlob(reportElement('targetReportCanvas'))})]);
        reportStatus('Image copied. Paste it into this group’s WeChat conversation.');
    } catch(err) {reportStatus(err.message+' Use Download PNG if the browser blocks copying.');}
}
async function copyTargetReportMessage() {
    const text=reportElement('targetReportMessage');saveTargetReportMessage();
    try {
        if(navigator.clipboard?.writeText) await navigator.clipboard.writeText(text.value);
        else {text.focus();text.select();if(!document.execCommand('copy')) throw new Error('Select the message and copy it manually.');}
        reportStatus('Message copied. Paste it below the image in WeChat.');
    } catch(err) {text.focus();text.select();reportStatus('Copy blocked. The message is selected; press Ctrl+C or use your device’s Copy command.');}
}
async function downloadTargetReportImage() {try {const g=targetReportState.groups[targetReportState.index];downloadReportBlob(await targetReportBlob(reportElement('targetReportCanvas')),targetReportFilename(g)+'.png');reportStatus('PNG downloaded. Attach it to this group in WeChat.');} catch(err){reportStatus(err.message);}}
function downloadTargetReportMessage() {saveTargetReportMessage();const g=targetReportState.groups[targetReportState.index];downloadReportBlob(new Blob([g.draftMessage],{type:'text/plain;charset=utf-8'}),targetReportFilename(g)+'.txt');}
async function downloadTargetReports() {
    if(targetReportState.busy) return;saveTargetReportMessage();targetReportState.busy=true;
    const groups=targetReportState.groups.slice(), generatedAt=targetReportState.generatedAt,run=targetReportState.run;
    const button=reportElement('downloadTargetReports');button.disabled=true;reportStatus('Preparing PNG and text files for every group…');
    try {
        const files=[];
        for(let i=0;i<groups.length;i++) {
            const g=groups[i],prefix=String(i+1).padStart(2,'0')+'-'+targetReportFilename(g);
            const canvas=drawTargetReport(document.createElement('canvas'),g);
            files.push({name:prefix+'.png',bytes:new Uint8Array(await (await targetReportBlob(canvas)).arrayBuffer())});
            files.push({name:prefix+'.txt',bytes:new TextEncoder().encode(g.draftMessage ?? reportMessage(g))});
        }
        const range=groups[0]?.from ? `period-reports-${groups[0].from}-${groups[0].to}` : `target-reports-${ClassCalendarCore.beijingDate(generatedAt)}`;
        downloadReportBlob(targetReportsZip(files),range+'.zip');
        if(run===targetReportState.run) reportStatus('ZIP downloaded. Each numbered group has a matching PNG and text file.');
    } catch(err){if(run===targetReportState.run) reportStatus(err.message);}
    finally{if(run===targetReportState.run){targetReportState.busy=false;button.disabled=false;}}
}
// Small stored ZIP writer, so exports need no external library or network service.
function targetReportsZip(files) {
    const parts=[],central=[];let offset=0;
    const u16=(v,n,x)=>v.setUint16(n,x,true),u32=(v,n,x)=>v.setUint32(n,x,true);
    for(const file of files) {
        const name=new TextEncoder().encode(file.name),bytes=file.bytes;let crc=0xffffffff;
        for(const byte of bytes){crc^=byte;for(let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;
        const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x800);u16(v,12,0x21);u32(v,14,crc);u32(v,18,bytes.length);u32(v,22,bytes.length);u16(v,26,name.length);h.set(name,30);parts.push(h,bytes);
        const c=new Uint8Array(46+name.length),w=new DataView(c.buffer);u32(w,0,0x02014b50);u16(w,4,20);u16(w,6,20);u16(w,8,0x800);u16(w,14,0x21);u32(w,16,crc);u32(w,20,bytes.length);u32(w,24,bytes.length);u16(w,28,name.length);u32(w,42,offset);c.set(name,46);central.push(c);offset+=h.length+bytes.length;
    }
    const length=central.reduce((n,c)=>n+c.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);u32(v,0,0x06054b50);u16(v,8,files.length);u16(v,10,files.length);u32(v,12,length);u32(v,16,offset);
    return new Blob([...parts,...central,end],{type:'application/zip'});
}
