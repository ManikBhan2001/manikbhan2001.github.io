'use strict';
{
  const root = document.documentElement;

  // Add ?role=it to the address to open the IT support version directly.
  const asked = new URLSearchParams(location.search).get('role');
  root.dataset.role = asked === 'it' ? 'it' : 'soc';

  // Sample sign-ins, in seconds after 09:00.
  const every = (from, to, step) => {
    const times = [];
    for (let t = from; t <= to; t += step) times.push(Math.round(t));
    return times;
  };
  // The attack: ten bursts of five guesses, one burst every 33 seconds.
  const guesses = every(1938, 1938 + 9 * 33, 33).flatMap(start => every(start, start + 12, 3));
  const accounts = [
    { name: 'finance-02', fail: [], ok: [140, 1900, 3120] },
    { name: 'reception-01', fail: [662, 671, 683, 699], ok: [741] },
    { name: 'hr-01', fail: [2430], ok: [300, 2502] },
    { name: 'warehouse-04', fail: every(20, 3599, 50), ok: [] },
    { name: 'svc-backup', fail: guesses, ok: [2271] }
  ];
  const HOUR = 3600;
  const WINDOW = 300; // five minutes, the same as "bin _time span=5m"

  for (const account of accounts) {
    account.counts = Array(HOUR / WINDOW).fill(0);
    for (const t of account.fail) account.counts[Math.floor(t / WINDOW)] += 1;
    account.peak = Math.max(...account.counts);
  }
  const attack = accounts.find(a => a.name === 'svc-backup');

  const flaggedAt = limit => accounts.filter(a => a.peak >= limit);

  const SVG = 'http://www.w3.org/2000/svg';
  const add = (parent, tag, attrs, text) => {
    const node = document.createElementNS(SVG, tag);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  };

  function draw(svg, limit) {
    const width = svg.clientWidth;
    const height = svg.clientHeight;
    if (!width) return;
    const css = getComputedStyle(root);
    const ink = css.getPropertyValue('--ink').trim();
    const signal = css.getPropertyValue('--signal').trim();
    const bg = css.getPropertyValue('--bg').trim() || '#0b1016';
    const muted = css.getPropertyValue('--muted').trim() || ink;

    const left = 104;
    const right = 14;
    const bottom = 26;
    const row = (height - bottom) / accounts.length;
    const x = t => left + (t / HOUR) * (width - left - right);

    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    accounts.forEach((account, i) => {
      const top = i * row;
      const mid = top + row / 2;
      const tick = row * 0.27;
      add(svg, 'line', { x1: 0, x2: width, y1: top + row, y2: top + row, stroke: ink, 'stroke-opacity': 0.18 });
      add(svg, 'text', { x: 0, y: mid + 5, fill: ink, 'font-weight': account.peak >= limit ? 700 : 400 }, account.name);

      account.counts.forEach((count, bin) => {
        if (count >= limit) {
          add(svg, 'rect', { x: x(bin * WINDOW), y: top + 3, width: x(WINDOW) - x(0) + 0.5, height: row - 6, fill: signal });
        }
      });
      for (const t of account.fail) {
        const inAlert = account.counts[Math.floor(t / WINDOW)] >= limit;
        add(svg, 'line', { x1: x(t), x2: x(t), y1: mid - tick, y2: mid + tick, stroke: inAlert ? bg : ink, 'stroke-width': inAlert || width < 480 ? 1.4 : 2 });
      }
      for (const t of account.ok) {
        add(svg, 'circle', { cx: x(t), cy: mid, r: 5.5, fill: bg, stroke: ink, 'stroke-width': 2 });
      }
    });

    const labels = width < 480 ? [0, 30, 60] : [0, 15, 30, 45, 60];
    for (const minute of labels) {
      const anchor = minute === 0 ? 'start' : minute === 60 ? 'end' : 'middle';
      const label = minute === 60 ? '10:00' : `09:${String(minute).padStart(2, '0')}`;
      add(svg, 'text', { x: minute === 60 ? width : x(minute * 60), y: height - 6, 'text-anchor': anchor, fill: muted }, label);
    }
  }

  function verdict(limit) {
    const flagged = flaggedAt(limit);
    const isIt = root.dataset.role === 'it';
    if (!flagged.includes(attack)) {
      return ['You missed it.', 'Nothing alerts, but someone guessed the svc-backup password and signed in at 09:37. The limit is too high.'];
    }
    if (flagged.length > 1) {
      const noise = flagged.filter(a => a !== attack).map(a => a.name).join(' and ');
      return ['You caught it, with extra noise.', `${flagged.length} accounts alert, but only svc-backup is an attack. The limit is low enough to flag ${noise} too.`];
    }
    const next = isIt
      ? 'My next step in IT support: send it to security with the times and source address.'
      : 'My next step as a first-line analyst: save the evidence, escalate, and check what the account did after 09:37.';
    return ['You caught it, and nothing else.', `svc-backup failed ${attack.peak} times in five minutes, then signed in at 09:37. ${next}`];
  }

  document.addEventListener('DOMContentLoaded', () => {
    const svg = document.getElementById('plot');
    const slider = document.getElementById('limit');
    const result = document.getElementById('result');
    const projects = document.getElementById('projects');
    const experience = document.getElementById('experience');

    const update = () => {
      const limit = Number(slider.value);
      document.getElementById('limit-out').textContent = limit;
      document.getElementById('spl-limit').textContent = limit;
      slider.setAttribute('aria-valuetext', `${limit} failed sign-ins`);
      const [title, detail] = verdict(limit);
      const strong = document.createElement('strong');
      strong.textContent = title;
      result.replaceChildren(strong, detail);
      draw(svg, limit);
    };

    const setRole = role => {
      root.dataset.role = role;
      document.getElementById(`role-${role}`).checked = true;
      // IT support managers see work experience first; SOC managers see the labs first.
      if (role === 'it') projects.before(experience);
      else experience.before(projects);
      update();
    };

    for (const input of document.querySelectorAll('input[name="role"]')) {
      input.addEventListener('change', () => {
        setRole(input.value);
        const url = new URL(location.href);
        if (input.value === 'it') url.searchParams.set('role', 'it');
        else url.searchParams.delete('role');
        try { history.replaceState(null, '', url); } catch { /* opened as a local file */ }
      });
    }
    slider.addEventListener('input', update);
    new ResizeObserver(() => draw(svg, Number(slider.value))).observe(svg);
    setRole(root.dataset.role);
  });
}
