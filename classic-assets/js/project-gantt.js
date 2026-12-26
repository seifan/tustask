(function () {
  'use strict';
  const dayMs = 86400000;
  const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', month:'long', day:'numeric'});
  const fullDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', year:'numeric', month:'numeric', day:'numeric'});
  const monthFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', year:'numeric', month:'long'});
  const dayFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', day:'numeric'});
  const numberFormat = new Intl.NumberFormat('fa-IR');
  const persianDay = new Intl.DateTimeFormat('en-u-ca-persian', {timeZone:'UTC', day:'numeric'});
  const statusLabels = {done:'تکمیل‌شده', doing:'در حال انجام', todo:'شروع‌نشده', late:'دارای تأخیر'};
  const priorityLabels = {normal:'عادی', important:'مهم', urgent:'ضروری'};
  const localToday = () => {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / dayMs;
  };
  const progressText = value => value == null ? 'نامشخص' : numberFormat.format(value) + '٪';
  const dateText = value => value == null ? 'نامشخص' : fullDate.format(value * dayMs);
  const presentationStatus = (status, end) => status !== 'done' && end != null && end < localToday() ? 'late' : status;

  function nearestDependencyLane(blocked, preferred, width) {
    let start = 6;
    let nearest = null;
    const consider = end => {
      if (end < start) return;
      const x = Math.max(start, Math.min(preferred, end));
      if (nearest === null || Math.abs(x - preferred) < Math.abs(nearest - preferred)) nearest = x;
    };
    for (const [left, right] of blocked.sort((a, b) => a[0] - b[0])) {
      consider(Math.min(left, width - 6));
      start = Math.max(start, right);
    }
    consider(width - 6);
    return nearest;
  }

  class DependencyLayer extends HTMLElement {
    connectedCallback() {
      this.observer = new ResizeObserver(() => this.draw());
      this.observer.observe(this);
    }

    disconnectedCallback() {
      this.observer?.disconnect();
    }

    draw() {
      if (!matchMedia('(min-width:901px)').matches) return;
      const bounds = this.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
      svg.setAttribute('role','img');
      svg.setAttribute('aria-label','وابستگی‌های زمان‌بندی وظایف');
      const positions = new Map([...this.parentElement.querySelectorAll('.project-gantt-bar')].map(bar => [bar, bar.getBoundingClientRect()]));
      const obstacles = [...positions.values()];
      const lanes = [];
      const departures = new Map();
      for (const edge of this.edges) {
        const source = this.bars.get(String(edge.prerequisite_id));
        const from = positions.get(source);
        const to = positions.get(this.bars.get(String(edge.task_id)));
        if (!from || !to) continue;
        const type = /^(FS|SS|FF|SF)$/.test(edge.dependency_type) ? edge.dependency_type : 'FS';
        const point = (box, end) => {
          const outward = end === 'S' ? 1 : -1;
          const x = (outward === 1 ? box.right : box.left) - bounds.left;
          return {x,y:box.top+box.height/2-bounds.top,outward};
        };
        const a = point(from,type[0]), b = point(to,type[1]);
        const ax = a.x + a.outward * 8;
        const bx = b.x + b.outward * 8;
        const direction = Math.sign(b.y - a.y);
        // Leave and enter each row through the gap on the side facing the other row.
        const ay = a.y + direction * (from.height / 2 + 3);
        const by = b.y - direction * (to.height / 2 + 3);
        const low = Math.min(ay, by), high = Math.max(ay, by);
        const blocked = obstacles.filter(box => box.top - bounds.top < high + 2 && box.bottom - bounds.top > low - 2)
          .map(box => [box.left - bounds.left - 4, box.right - bounds.left + 4]);
        const occupied = lanes.filter(other => high >= other.low && low <= other.high)
          .map(other => [other.x - 5, other.x + 5]);
        const preferred = (ax + bx) / 2;
        const closest = nearestDependencyLane(blocked, preferred, bounds.width);
        const distinct = nearestDependencyLane([...blocked, ...occupied], preferred, bounds.width);
        if (closest === null) continue;
        const lane = distinct !== null && Math.abs(distinct - preferred) <= Math.abs(closest - preferred) + 24 ? distinct : closest;
        lanes.push({x: lane, low, high});
        const tip = b.x;
        const base = tip+b.outward*7;
        const path = document.createElementNS(svg.namespaceURI,'path');
        const key = edge.prerequisite_id + ':' + type[0];
        const existing = this.groupDepartures && departures.get(key);
        path.setAttribute('d',`${existing ? `M${ax},${a.y}` : `M${a.x},${a.y} H${ax}`} V${ay} H${lane} V${by} H${bx} V${b.y} H${tip} M${base},${b.y-4} L${tip},${b.y} L${base},${b.y+4}`);
        path.dataset.dependencyType=type;
        if (existing) {
          existing.append(path);
          continue;
        }
        const connection = document.createElementNS(svg.namespaceURI, 'g');
        connection.style.setProperty('--dependency-hue', source.closest('.project-gantt-row').style.getPropertyValue('--gantt-hue'));
        const node = document.createElementNS(svg.namespaceURI, 'circle');
        node.setAttribute('cx', a.x);
        node.setAttribute('cy', a.y);
        node.setAttribute('r', 3);
        connection.append(path, node);
        svg.append(connection);
        if (this.groupDepartures) departures.set(key, connection);
      }
      this.replaceChildren(svg);
    }
  }
  customElements.define('vira-gantt-dependencies', DependencyLayer);

  function day(value) {
    const iso = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const stamp = Date.parse(iso + 'T00:00:00Z');
    return Number.isFinite(stamp) ? stamp / dayMs : null;
  }

  function render(structure, members, selectedScale=null, timeline=null) {
    const make = (tag, cls, label) => {
      const element = document.createElement(tag);
      if (cls) element.className = cls;
      if (label != null) element.textContent = label;
      return element;
    };
    const section = make('section', 'project-gantt' + (timeline ? ' project-timeline-chart' : ''));
    section.append(make('h3', '', timeline ? 'زمان‌بندی پروژه' : 'نمودار گانت'));
    const rows = [];
    const names = new Map(members.map(member => [String(member.user_id), member.display_name || member.username]));
    const usernames = new Map(members.map(member => [String(member.user_id), member.username || member.display_name]));
    function assignees(entries, field, lookup=names) {
      const byId = new Map();
      for (const entry of entries) {
        const key = String(entry[field]), name = lookup.get(String(entry.user_id));
        if (!name) continue;
        if (!byId.has(key)) byId.set(key, []);
        byId.get(key).push(name);
      }
      return byId;
    }
    const taskOwners = assignees(structure.assignments || [], 'task_id');
    const taskPhotos = assignees(structure.assignments || [], 'task_id', usernames);
    const phaseOwners = assignees(structure.phase_assignments || [], 'phase_id');
    const phasePhotos = assignees(structure.phase_assignments || [], 'phase_id', usernames);
    let groupIndex = 0;
    const nextHue = () => Math.round((215 + groupIndex++ * 137.508) % 360);
    const addTask = (task, depth, hue = nextHue(), visible = true) => {
      const key = 'task:' + task.id;
      const descendants = children.get(String(task.id)) || [];
      rows.push({id:task.id,key,title:task.title,owners:taskOwners.get(String(task.id)),photos:taskPhotos.get(String(task.id)),start:day(task.effective_start),
        end:day(task.effective_end),progress:task.effective_progress,depth,hue,visible,children:descendants,
        status:task.effective_status,description:task.description,priority:task.priority,
        subtask:task.parent_id!=null});
      for (const child of descendants) addTask(child, depth + 1, hue, visible && (!timeline || timeline.expanded.has(key)));
    };
    const children = new Map(), roots = new Map();
    const phases = new Set(structure.phases.map(phase => String(phase.id)));
    for (const task of structure.tasks) {
      const map = task.parent_id == null ? roots : children;
      const key = map === roots ? (phases.has(String(task.phase_id)) ? String(task.phase_id) : '') : String(task.parent_id);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    }
    for (const phase of structure.phases) {
      const key = 'phase:' + phase.id;
      const descendants = roots.get(String(phase.id)) || [];
      const status = phase.progress >= 100 ? 'done' : descendants.some(task => task.effective_status !== 'todo') ? 'doing' : 'todo';
      rows.push({key,title:phase.title,owners:phaseOwners.get(String(phase.id)),photos:phasePhotos.get(String(phase.id)),start:day(phase.start_on),end:day(phase.end_on),
        progress:descendants.length ? phase.progress : null,depth:0,hue:nextHue(),phase:true,visible:true,children:descendants,
        status,description:phase.description});
      for (const task of descendants) addTask(task, 1, undefined, !timeline || timeline.expanded.has(key));
    }
    for (const task of roots.get('') || []) addTask(task, 0);
    const bounds = rows.flatMap(row => [row.start, row.end]).filter(value => value != null);
    if (!bounds.length && !timeline) {
      section.append(make('p', '', 'هنوز تاریخی برای نمایش در گانت ثبت نشده است.'));
      return section;
    }
    if (timeline) bounds.push(localToday());
    const first = Math.min(...bounds), last = Math.max(...bounds);
    const days = last - first + 1;
    const requestedScale = selectedScale ?? (days > 90 ? Math.max(30, Math.ceil(days / 65)) : days > 28 ? 7 : days > 7 ? 2 : 1);
    const compactScale = timeline && Math.ceil(days / requestedScale) > 366;
    const cell = compactScale ? Math.max(365,Math.ceil(days / 120)) : requestedScale;
    const calendarMonths = timeline && cell === 30;
    const intervals = [];
    for (let offset = 0; offset < days;) {
      const stamp = first + offset;
      let end = offset + cell;
      if (calendarMonths) {
        end = offset + 29 - Number(persianDay.format(stamp * dayMs));
        do { end++; } while (persianDay.format((first + end) * dayMs) !== '1');
      }
      intervals.push({offset, length:end - offset});
      offset = end;
    }
    const ticks = intervals.length, span = intervals.at(-1).offset + intervals.at(-1).length;
    const scroll = make('div', 'project-gantt-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role','region');
    scroll.setAttribute('aria-label','جدول زمان‌بندی پروژه');
    const grid = make('div', 'project-gantt-grid');
    if (calendarMonths) grid.classList.add('project-timeline-monthly');
    grid.style.setProperty('--gantt-width', Math.max(560, Math.min(ticks * 88, 6000)) + 'px');
    const chartWidth = Math.max(560, Math.min(ticks * (cell===1?32:88), 12000));
    grid.style.setProperty('--gantt-desktop-width', chartWidth + 'px');
    grid.style.setProperty('--gantt-cell', 100 / ticks + '%');
    if (calendarMonths) {
      const divisions = intervals.slice(1).map(({offset})=>{
        const x = offset / span * 100 + '%';
        return `transparent ${x}, var(--timeline-grid) ${x}, transparent calc(${x} + 1px)`;
      });
      if (divisions.length) grid.style.setProperty('--timeline-month-grid',`linear-gradient(to left, transparent, ${divisions.join(', ')})`);
    }
    if (timeline) {
      const week = 7 / span * 100;
      const firstSaturday = ((2 - first) % 7 + 7) % 7 / span * 100;
      grid.style.setProperty('--timeline-week-grid',`repeating-linear-gradient(to left,
        var(--timeline-week-line) ${firstSaturday - week}% calc(${firstSaturday - week}% + 1px),
        transparent calc(${firstSaturday - week}% + 1px) ${firstSaturday}%)`);
    }
    const today=localToday();
    if(today>=first&&today<=last){
      grid.classList.add('project-gantt-has-today');
      grid.style.setProperty('--gantt-today',(today-first+0.5)/span*100+'%');
    }
    const header = make('div', 'project-gantt-row project-gantt-header');
    const scale = make('div', 'project-gantt-scale');
    scale.style.gridTemplateColumns = calendarMonths
      ? intervals.map(interval => `minmax(0,${interval.length}fr)`).join(' ')
      : `repeat(${ticks}, minmax(0, 1fr))`;
    const step = Math.max(1, Math.ceil(ticks / 65));
    const months=make('div','project-gantt-months');
    let activeMonth=null;
    for (let i = 0; i < ticks; i += step) {
      const stamp=(first + intervals[i].offset) * dayMs;
      const month=monthFormat.format(stamp);
      if(month!==activeMonth?.textContent){
        activeMonth=make('strong','',month);
        activeMonth.style.gridColumnStart=i+1;
        months.append(activeMonth);
      }
      activeMonth.style.gridColumnEnd=Math.min(i+step,ticks)+1;
      const label = make('span', 'project-gantt-tick');
      label.style.gridColumn = (i + 1) + ' / span ' + Math.min(step, ticks - i);
      label.append(make('span','project-gantt-tick-mobile',(days>365?fullDate:dateFormat).format(stamp)),
        make('span','project-gantt-tick-desktop',calendarMonths ? '' : dayFormat.format(stamp)));
      scale.append(label);
    }
    scale.prepend(months);
    const detailsHeader=make('div','project-gantt-name project-gantt-details');
    detailsHeader.append(make('strong','project-gantt-mobile-heading','فعالیت'),make('strong','project-gantt-desktop-cell','نام کار'),
      ...['مسئول','تاریخ شروع','تاریخ پایان','پیشرفت'].map(label=>make('span','project-gantt-desktop-cell',label)));
    if(today>=first&&today<=last)scale.append(make('span','project-gantt-today-label','امروز'));
    header.append(detailsHeader, scale);
    grid.append(header);
    const bars = new Map();
    const rerender = (selector, unit = cell, revealToday = false) => {
      const {scrollLeft,scrollTop} = scroll;
      const next = render(structure,members,unit,timeline);
      section.replaceWith(next);
      const nextScroll = next.querySelector('.project-gantt-scroll');
      nextScroll.scrollTop = scrollTop;
      nextScroll.scrollLeft = scrollLeft;
      if (revealToday) next.querySelector('[data-timeline-action="today"]')?.click();
      next.querySelector(selector)?.focus({preventScroll:true});
    };
    for (const row of rows) {
      if (!row.visible) continue;
      const line = make('div', 'project-gantt-row' + (row.phase ? ' project-gantt-phase' : '') + (row.subtask ? ' project-gantt-subtask' : ''));
      const status = presentationStatus(row.status,row.end);
      const majorRow = row.phase || row.depth===0 || row.children.length>0;
      line.style.setProperty('--gantt-hue',row.hue);
      if (timeline) {
        line.dataset.timelineStatus = status;
        if (majorRow) line.classList.add('project-timeline-group');
      }
      const name = make('div', 'project-gantt-name project-gantt-details');
      const text = make('div');
      if (timeline && row.children.length) {
        const toggle = make('button','project-timeline-disclosure',row.title);
        toggle.type = 'button';
        toggle.dataset.timelineKey = row.key;
        toggle.setAttribute('aria-expanded',String(timeline.expanded.has(row.key)));
        toggle.addEventListener('click',() => {
          if (!timeline.expanded.delete(row.key)) timeline.expanded.add(row.key);
          rerender(`[data-timeline-key="${row.key}"]`);
        });
        text.append(toggle,make('small','','تکمیل ‎'+numberFormat.format(row.children.filter(task=>task.effective_status==='done').length)
          +' از '+numberFormat.format(row.children.length)+' کار'));
      } else {
        text.append(make('strong','',row.title));
        if (row.owners?.length) text.append(make('small','',row.owners.join('، ')));
      }
      const owners=make('span','project-gantt-desktop-cell project-gantt-owner',row.owners?.join('، ')||'—');
      owners.title=owners.textContent;
      const dateCell=value=>make('span','project-gantt-desktop-cell',value==null?'—':(days>365?fullDate:dateFormat).format(value*dayMs));
      const percent=make('span','project-gantt-desktop-cell project-gantt-percent',timeline ? progressText(row.progress) : numberFormat.format(row.progress||0)+'٪');
      const meter=make('progress');
      meter.max=100;
      meter.value=row.progress||0;
      meter.setAttribute('aria-label','پیشرفت '+row.title);
      if (!timeline || row.progress!=null) percent.append(meter);
      name.append(text,owners,dateCell(row.start),dateCell(row.end),percent);
      if (timeline && majorRow) {
        const badge = make('span','project-timeline-percent',progressText(row.progress));
        name.append(badge);
      }
      name.style.setProperty('--gantt-depth', row.depth);
      const track = make('div', 'project-gantt-track');
      if (row.start != null || row.end != null) {
        const start = row.start ?? row.end, end = Math.max(start, row.end ?? start);
        const progress = Math.max(0, Math.min(100, Number(row.progress) || 0));
        const label = [row.start != null ? 'شروع ' + fullDate.format(start * dayMs) : '',
          row.end != null ? 'پایان ' + fullDate.format(end * dayMs) : '', numberFormat.format(progress) + '٪'].filter(Boolean).join('، ');
        const bar = make(timeline ? 'button' : 'span', 'project-gantt-bar');
        bar.style.insetInlineStart = (start - first) / span * 100 + '%';
        bar.style.width = (end - start + 1) / span * 100 + '%';
        bar.style.setProperty('--gantt-progress', progress + '%');
        const ownerLabel = row.owners?.length ? '، مسئولان: ' + row.owners.join('، ') : '';
        bar.title = label + ownerLabel;
        if (timeline) {
          bar.type = 'button';
          bar.addEventListener('click',()=>timeline.details(row));
        } else bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', row.title + '، ' + label + ownerLabel);
        const pictures = make('span','gantt-portrait-stack');
        pictures.setAttribute('aria-hidden','true');
        for (const username of new Set(row.photos || [])) {
          const photo = make('span','gantt-owner-portrait');
          if (window.TusTaskDemoAvatar?.(photo,username)) pictures.append(photo);
        }
        if (pictures.childElementCount) {
          const total = pictures.childElementCount;
          while (pictures.childElementCount > 4) pictures.lastElementChild.remove();
          if (total > 4) pictures.append(make('span','gantt-portrait-more','+'+numberFormat.format(total-4)));
          bar.classList.add('has-gantt-portraits');
          if (end >= last - 2) bar.classList.add('gantt-portraits-align-end');
          bar.append(pictures);
        } else if (!timeline) bar.append(make('span', '', numberFormat.format(progress) + '٪'));
        if (row.id!=null) bars.set(String(row.id),bar);
        track.append(bar);
      } else {
        const undated = make(timeline ? 'button' : 'span','project-gantt-undated','بدون تاریخ');
        if (timeline) {
          undated.type = 'button';
          undated.addEventListener('click',()=>timeline.details(row));
          undated.setAttribute('aria-label','جزئیات '+row.title+' بدون تاریخ');
        }
        track.append(undated);
      }
      line.append(name, track);
      grid.append(line);
    }
    if(structure.dependencies?.length && (!timeline || timeline.dependencies)){
      grid.classList.add('project-gantt-has-dependencies');
      const layer=make('vira-gantt-dependencies','project-gantt-dependencies');
      layer.edges=structure.dependencies;
      layer.bars=bars;
      layer.groupDepartures=Boolean(timeline);
      grid.append(layer);
    }
    const tools=make('div','project-gantt-desktop-tools');
    const zoom=make('div','project-gantt-zoom');
    zoom.setAttribute('role','group');
    zoom.setAttribute('aria-label','مقیاس زمانی نمودار گانت');
    const scales = timeline ? [['روزانه',1],['هفتگی',7],['ماهانه',30]] : [['روز',1],['هفته',7],['ماه',30],['سه‌ماه',90],['سال',365]];
    for(const [label,unit] of scales){
      const control=make('button','',label);
      control.type='button';
      control.dataset.unit=unit;
      control.setAttribute('aria-pressed',String(cell===unit));
      if(Math.ceil(days/unit)>366){
        control.disabled=true;
        control.title='برای این بازه، مقیاس بزرگ‌تری انتخاب کنید.';
      }
      control.addEventListener('click',()=>{
        if (timeline) return rerender(`[data-unit="${unit}"]`,unit,true);
        const next=render(structure,members,unit);
        section.replaceWith(next);
        next.querySelector('[data-unit="'+unit+'"]').focus();
      });
      zoom.append(control);
    }
    tools.append(...(timeline ? [] : [make('strong','','مقیاس زمان')]),zoom);
    if (compactScale) tools.append(make('span','','مقیاس فشرده'));
    if (timeline) {
      const control = (key,label,action,text=label) => {
        const button = make('button','',text);
        button.type = 'button';
        button.dataset.timelineAction = key;
        button.title = label;
        button.setAttribute('aria-label',label);
        button.addEventListener('click',action);
        tools.append(button);
        return button;
      };
      const focusAction = key => rerender(`[data-timeline-action="${key}"]`);
      const changeZoom = amount => {
        timeline.zoom = Math.max(0.65,Math.min(3,timeline.zoom+amount));
        grid.style.setProperty('--gantt-desktop-width', Math.round(chartWidth * timeline.zoom)+'px');
      };
      changeZoom(0);
      control('zoom-in','بزرگ‌نمایی',()=>changeZoom(0.25),'+');
      control('zoom-out','کوچک‌نمایی',()=>changeZoom(-0.25),'−');
      control('today','امروز',()=>{
        const marker = scale.querySelector('.project-gantt-today-label');
        const box = scroll.getBoundingClientRect();
        scroll.scrollBy({left:marker.getBoundingClientRect().left-(box.left+box.width/3)});
      });
      control('open','باز کردن همه',()=>{
        rows.filter(row=>row.children.length).forEach(row=>timeline.expanded.add(row.key));
        focusAction('open');
      });
      control('close','بستن همه',()=>{timeline.expanded.clear();focusAction('close');});
      const links = control('dependencies','نمایش وابستگی‌ها',()=>{
        timeline.dependencies = !timeline.dependencies;
        focusAction('dependencies');
      },'وابستگی‌ها');
      links.setAttribute('aria-pressed',String(timeline.dependencies));
      const fullscreen = control('fullscreen','تمام‌صفحه',()=>{
        if (document.fullscreenElement) void document.exitFullscreen();
        else void section.parentElement.requestFullscreen().catch(()=>{});
      });
      fullscreen.disabled = !document.fullscreenEnabled;
    }
    scroll.append(grid);
    section.append(tools);
    if (timeline && !rows.length) section.append(make('p','','هنوز فعالیتی برای زمان‌بندی ثبت نشده است.'));
    section.append(scroll);
    return section;
  }

  function timelineNode(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function timelineMetrics(structure) {
    const {project,phases,tasks} = structure;
    const active = tasks.filter(task=>task.effective_status === 'doing');
    const currentPhases = phases.filter(phase=>active.some(task=>String(task.phase_id)===String(phase.id)));
    const open = tasks.filter(task=>task.parent_id==null && task.effective_status!=='done');
    const overdue = open.filter(task=>day(task.effective_end)!=null && day(task.effective_end)<localToday()).length;
    const due = day(project.due_at);
    const remaining = due == null ? null : due - localToday();
    const completed = tasks.filter(task=>task.effective_status==='done').length;
    const panel = timelineNode('div',null,'project-timeline-metrics');
    const current = currentPhases.length === 1 ? currentPhases[0].title
      : currentPhases.length > 1 ? numberFormat.format(currentPhases.length)+' فاز فعال' : 'نامشخص';
    const cards = [
      ['پیشرفت کلی پروژه',progressText(tasks.length ? project.progress : null),numberFormat.format(completed)+' از '+numberFormat.format(tasks.length)+' کار تکمیل شده'],
      ['انحراف زمانی','نامشخص','برنامهٔ مبنا ثبت نشده است'],
      ['فاز جاری',current,currentPhases.length ? 'در حال انجام' : 'فاز فعالی مشخص نیست'],
      ['مرحله‌های باز',numberFormat.format(open.length),overdue ? numberFormat.format(overdue)+' موعد گذشته' : open.length ? 'بدون موعد گذشتهٔ مشخص' : 'بدون مرحلهٔ باز'],
      ['تاریخ تحویل',dateText(due),remaining == null ? 'زمان باقی‌مانده نامشخص' : remaining === 0 ? 'امروز'
        : numberFormat.format(Math.abs(remaining))+(remaining>0?' روز باقی‌مانده':' روز از موعد گذشته')]
    ];
    cards.forEach(([label,value,note],index)=>{
      const card = timelineNode('article');
      const copy = timelineNode('div');
      copy.append(timelineNode('span',label),timelineNode('strong',value),timelineNode('small',note));
      card.append(copy);
      if (index===0 && tasks.length) {
        const ring = timelineNode('span',null,'project-desktop-ring');
        ring.setAttribute('aria-hidden','true');
        ring.style.setProperty('--project-percent',Number(project.progress)+'%');
        card.append(ring);
      }
      panel.append(card);
    });
    return panel;
  }

  function renderTimeline(structure,members,openStage,canEditStage) {
    const pane = timelineNode('div',null,'project-timeline-content');
    pane.append(timelineMetrics(structure));
    const dialog = timelineNode('dialog',null,'project-timeline-details');
    const close = timelineNode('button','بستن');
    close.type = 'button';
    close.addEventListener('click',()=>dialog.close());
    const heading = timelineNode('h3');
    heading.id = 'project-timeline-detail-title';
    dialog.setAttribute('aria-labelledby',heading.id);
    const fields = timelineNode('dl');
    const action = timelineNode('button');
    action.type = 'button';
    dialog.append(heading,fields,action,close);
    const byId = new Map(structure.tasks.map(task=>[String(task.id),task]));
    const related = new Map();
    for (const edge of structure.dependencies || []) {
      for (const [id,other,label] of [[edge.task_id,edge.prerequisite_id,'پیش‌نیاز'],[edge.prerequisite_id,edge.task_id,'وابسته']]) {
        const key = String(id);
        if (!related.has(key)) related.set(key,[]);
        if (byId.has(String(other))) related.get(key).push(label+' '+byId.get(String(other)).title+' ('+edge.dependency_type+')');
      }
    }
    const chart = timelineNode('div',null,'project-timeline-frame');
    const state = {
      expanded:new Set(), dependencies:true, zoom:1,
      details(row) {
        heading.textContent = row.title;
        fields.replaceChildren();
        const entries = [
          ['مسئول',row.owners?.join('، ')],['تاریخ شروع',dateText(row.start)],['تاریخ پایان',dateText(row.end)],
          ['پیشرفت',progressText(row.progress)],['وضعیت',statusLabels[presentationStatus(row.status,row.end)]],
          ['اولویت',priorityLabels[row.priority]],['وابستگی‌ها',related.get(String(row.id))?.join('، ')],
          ['توضیحات',row.description]
        ];
        entries.forEach(([label,value])=>fields.append(timelineNode('dt',label),timelineNode('dd',value||'—')));
        let task = byId.get(String(row.id));
        const edit = Boolean(canEditStage && task?.parent_id === null);
        while (task?.parent_id!=null) task=byId.get(String(task.parent_id));
        action.hidden = !task || !openStage;
        action.textContent = edit ? 'ویرایش مرحله' : 'مشاهدهٔ مرحله';
        action.onclick = () => {dialog.close();openStage(task.id,edit);};
        if (!dialog.open) dialog.showModal();
      }
    };
    chart.append(render(structure,members,30,state),dialog);
    pane.append(chart);
    return pane;
  }
  window.ViraProjectGantt = {render,renderTimeline,timelineMetrics};
})();
