(function () {
  'use strict';
  const dayMs = 86400000;
  const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', month:'long', day:'numeric'});
  const fullDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', year:'numeric', month:'numeric', day:'numeric'});
  const monthFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', year:'numeric', month:'long'});
  const dayFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', day:'numeric'});
  const numberFormat = new Intl.NumberFormat('fa-IR');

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
        path.setAttribute('d',`M${a.x},${a.y} H${ax} V${ay} H${lane} V${by} H${bx} V${b.y} H${tip} M${base},${b.y-4} L${tip},${b.y} L${base},${b.y+4}`);
        path.dataset.dependencyType=type;
        const connection = document.createElementNS(svg.namespaceURI, 'g');
        connection.style.setProperty('--dependency-hue', source.closest('.project-gantt-row').style.getPropertyValue('--gantt-hue'));
        const node = document.createElementNS(svg.namespaceURI, 'circle');
        node.setAttribute('cx', a.x);
        node.setAttribute('cy', a.y);
        node.setAttribute('r', 3);
        connection.append(path, node);
        svg.append(connection);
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

  function render(structure, members, selectedScale=null) {
    const make = (tag, cls, label) => {
      const element = document.createElement(tag);
      if (cls) element.className = cls;
      if (label != null) element.textContent = label;
      return element;
    };
    const section = make('section', 'project-gantt');
    section.append(make('h3', '', 'نمودار گانت'));
    const rows = [];
    const names = new Map(members.map(member => [String(member.user_id), member.display_name || member.username]));
    function assignees(entries, field) {
      const byId = new Map();
      for (const entry of entries) {
        const key = String(entry[field]), name = names.get(String(entry.user_id));
        if (!name) continue;
        if (!byId.has(key)) byId.set(key, []);
        byId.get(key).push(name);
      }
      return byId;
    }
    const taskOwners = assignees(structure.assignments || [], 'task_id');
    const phaseOwners = assignees(structure.phase_assignments || [], 'phase_id');
    let groupIndex = 0;
    const nextHue = () => Math.round((215 + groupIndex++ * 137.508) % 360);
    const addTask = (task, depth, hue = nextHue()) => {
      rows.push({id:task.id,title:task.title, owners:taskOwners.get(String(task.id)), start:day(task.effective_start), end:day(task.effective_end), progress:task.effective_progress, depth, hue, subtask:task.parent_id!=null, milestone:Number(task.is_milestone) === 1});
      for (const child of children.get(String(task.id)) || []) addTask(child, depth + 1, hue);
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
      rows.push({title:phase.title, owners:phaseOwners.get(String(phase.id)), start:day(phase.start_on), end:day(phase.end_on), progress:phase.progress, depth:0, hue:nextHue(), phase:true});
      for (const task of roots.get(String(phase.id)) || []) addTask(task, 1);
    }
    for (const task of roots.get('') || []) addTask(task, 0);
    const bounds = rows.flatMap(row => [row.start, row.end]).filter(value => value != null);
    if (!bounds.length) {
      section.append(make('p', '', 'هنوز تاریخی برای نمایش در گانت ثبت نشده است.'));
      return section;
    }
    const first = Math.min(...bounds), last = Math.max(...bounds);
    const days = last - first + 1;
    const cell = selectedScale ?? (days > 90 ? Math.max(30, Math.ceil(days / 65)) : days > 28 ? 7 : days > 7 ? 2 : 1);
    const ticks = Math.ceil(days / cell), span = ticks * cell;
    const scroll = make('div', 'project-gantt-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role','region');
    scroll.setAttribute('aria-label','جدول زمان‌بندی پروژه');
    const grid = make('div', 'project-gantt-grid');
    grid.style.setProperty('--gantt-width', Math.max(560, Math.min(ticks * 88, 6000)) + 'px');
    grid.style.setProperty('--gantt-desktop-width', Math.max(560, Math.min(ticks * (cell===1?32:88), 12000)) + 'px');
    grid.style.setProperty('--gantt-cell', 100 / ticks + '%');
    const clock=new Date();
    const today=Date.UTC(clock.getFullYear(),clock.getMonth(),clock.getDate())/dayMs;
    if(today>=first&&today<=last){
      grid.classList.add('project-gantt-has-today');
      grid.style.setProperty('--gantt-today',(today-first+0.5)/span*100+'%');
    }
    const header = make('div', 'project-gantt-row project-gantt-header');
    const scale = make('div', 'project-gantt-scale');
    scale.style.gridTemplateColumns = `repeat(${ticks}, minmax(0, 1fr))`;
    const step = Math.max(1, Math.ceil(ticks / 65));
    const months=make('div','project-gantt-months');
    let activeMonth=null;
    for (let i = 0; i < ticks; i += step) {
      const stamp=(first + i * cell) * dayMs;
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
        make('span','project-gantt-tick-desktop',dayFormat.format(stamp)));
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
    for (const row of rows) {
      const line = make('div', 'project-gantt-row' + (row.phase ? ' project-gantt-phase' : '') + (row.subtask ? ' project-gantt-subtask' : ''));
      line.style.setProperty('--gantt-hue', row.hue);
      const name = make('div', 'project-gantt-name project-gantt-details');
      const text = make('div');
      text.append(make('strong', '', row.title));
      if (row.owners?.length) text.append(make('small', '', row.owners.join('، ')));
      const owners=make('span','project-gantt-desktop-cell project-gantt-owner',row.owners?.join('، ')||'—');
      owners.title=owners.textContent;
      const dateCell=value=>make('span','project-gantt-desktop-cell',value==null?'—':(days>365?fullDate:dateFormat).format(value*dayMs));
      const percent=make('span','project-gantt-desktop-cell project-gantt-percent',numberFormat.format(row.progress||0)+'٪');
      const meter=make('progress');
      meter.max=100;
      meter.value=row.progress||0;
      meter.setAttribute('aria-label','پیشرفت '+row.title);
      percent.append(meter);
      name.append(text,owners,dateCell(row.start),dateCell(row.end),percent);
      name.style.setProperty('--gantt-depth', row.depth);
      const track = make('div', 'project-gantt-track');
      if (row.start != null || row.end != null) {
        const start = row.start ?? row.end, end = Math.max(start, row.end ?? start);
        const progress = Math.max(0, Math.min(100, Number(row.progress) || 0));
        const label = [row.start != null ? 'شروع ' + fullDate.format(start * dayMs) : '',
          row.end != null ? 'پایان ' + fullDate.format(end * dayMs) : '', numberFormat.format(progress) + '٪'].filter(Boolean).join('، ');
        const bar = make('span', 'project-gantt-bar' + (row.milestone ? ' is-milestone' : ''));
        bar.style.insetInlineStart = (start - first) / span * 100 + '%';
        bar.style.width = (end - start + 1) / span * 100 + '%';
        bar.style.setProperty('--gantt-progress', progress + '%');
        bar.title = label;
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', row.title + '، ' + label);
        if (!row.milestone) bar.append(make('span', '', numberFormat.format(progress) + '٪'));
        if (row.id!=null) bars.set(String(row.id),bar);
        track.append(bar);
      } else {
        track.append(make('span', 'project-gantt-undated', 'بدون تاریخ'));
      }
      line.append(name, track);
      grid.append(line);
    }
    if(structure.dependencies?.length){
      grid.classList.add('project-gantt-has-dependencies');
      const layer=make('vira-gantt-dependencies','project-gantt-dependencies');
      layer.edges=structure.dependencies;
      layer.bars=bars;
      grid.append(layer);
    }
    const tools=make('div','project-gantt-desktop-tools');
    const zoom=make('div','project-gantt-zoom');
    zoom.setAttribute('role','group');
    zoom.setAttribute('aria-label','مقیاس زمانی نمودار گانت');
    for(const [label,unit] of [['روز',1],['هفته',7],['ماه',30],['سه‌ماه',90],['سال',365]]){
      const control=make('button','',label);
      control.type='button';
      control.dataset.unit=unit;
      control.setAttribute('aria-pressed',String(cell===unit));
      if(Math.ceil(days/unit)>366){
        control.disabled=true;
        control.title='برای این بازه، مقیاس بزرگ‌تری انتخاب کنید.';
      }
      control.addEventListener('click',()=>{
        const next=render(structure,members,unit);
        section.replaceWith(next);
        next.querySelector('[data-unit="'+unit+'"]').focus();
      });
      zoom.append(control);
    }
    tools.append(make('strong','','مقیاس زمان'),zoom);
    scroll.append(grid);
    section.append(tools);
    section.append(scroll);
    return section;
  }

  window.ViraProjectGantt = {render};
})();
