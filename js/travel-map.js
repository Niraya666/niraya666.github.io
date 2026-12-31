(() => {
  const root = document.querySelector('#travel');
  const find = (selector) => root.querySelector(selector);
  const places = Array.from(root.querySelectorAll('.card'), (card) => ({
    ...JSON.parse(card.dataset.place),
    card,
  }));
  if (!places.length) return;

  const view = find('#view');
  const listLabel = view.textContent;
  view.hidden = false;
  view.onclick = () => {
    const list = find('#cards').classList.toggle('list');
    view.textContent = list ? view.dataset.grid : listLabel;
  };

  const region = find('#region');
  const years = root.querySelectorAll('[data-year]');
  const countries = (items) => new Set(items.map((x) => x.country));
  for (const c of countries(places)) region.add(new Option(c, c));
  let items = places,
    selected,
    photo = 0,
    map,
    markers;
  const position = (x) => [x.lat, x.lon];

  function fit() {
    map.fitBounds(items.map(position), {
      padding: [36, 40],
      maxZoom: 9,
      animate: false,
    });
    renderPins();
  }

  function renderPins() {
    markers.clearLayers();
    // Group nearby points in screen pixels at the current zoom.
    const groups = [];
    for (const place of items) {
      const point = map.latLngToLayerPoint(position(place));
      const group = groups.find((g) => g.point.distanceTo(point) < 34);
      if (group) group.members.push(place);
      else groups.push({ point, members: [place] });
    }
    for (const { members } of groups) {
      const multi = members.length > 1;
      const active = members.includes(selected);
      const size = multi ? 34 : active ? 24 : 18;
      const title = members.map((x) => x.name).join(' · ');
      const marker = L.marker(position(members[0]), {
        title,
        icon: L.divIcon({
          className: active ? 'pin sel' : 'pin',
          iconSize: [size, size],
          html: multi ? members.length : '●',
        }),
      }).addTo(markers);
      const text = document.createElement('span');
      text.textContent = title;
      marker.bindTooltip(text, { direction: 'top', offset: [0, -12] });
      marker.on('click', () => {
        root.dispatchEvent(new CustomEvent('travel:marker', {
          bubbles: true,
          detail: { marker_type: multi ? 'cluster' : 'place', place_count: members.length,
            place_name: multi ? undefined : members[0].name },
        }));
        if (multi)
          map.fitBounds(members.map(position), {
            padding: [56, 56],
            maxZoom: 18,
          });
        else show(members[0]);
      });
    }
  }

  function updatePhoto() {
    const images = selected.images || [];
    const current = images[photo];
    const img = find('.picture img');
    img.hidden = !current;
    find('.picture h2').hidden = !!current;
    find('.picture h2').textContent = selected.name;
    find('.controls').hidden = images.length < 2;
    if (!current) return;
    img.src = current.url;
    img.alt = img.title = current.caption || selected.name;
    find('.controls span').textContent = photo + 1 + ' / ' + images.length;
  }

  function show(place) {
    selected = place;
    photo = 0;
    updatePhoto();
    find('.details small').textContent =
      place.visitDate.replace('-', '.') + ' · ' + place.country;
    find('.details h2').textContent = place.name;
    find('.details p').textContent = place.description;
    const link = find('.details a');
    link.hidden = !place.postUrl;
    if (place.postUrl) link.href = place.card.href;
    else link.removeAttribute('href');
    renderPins();
  }

  function filter(year = find('.filters .on').dataset.year) {
    const matches = places.filter((x) => x.visitDate.startsWith(year));
    for (const o of region.options) {
      o.disabled = !!o.value && !matches.some((x) => x.country === o.value);
    }
    if (region.selectedOptions[0]?.disabled) region.value = '';
    items = matches.filter((x) => !region.value || x.country === region.value);
    for (const x of places) x.card.hidden = !items.includes(x);
    const totals = [
      items.length,
      countries(items).size,
      new Set(items.map((x) => x.postUrl).filter(Boolean)).size,
    ];
    root
      .querySelectorAll('.meta strong')
      .forEach((el, i) => (el.textContent = totals[i]));
    if (map) {
      fit();
      show(items[0]);
    }
  }

  find('.filters').hidden = false;
  region.onchange = () => filter();
  for (const button of years)
    button.onclick = () => {
      for (const b of years) {
        b.classList.toggle('on', b === button);
        b.setAttribute('aria-pressed', b === button);
      }
      region.value = '';
      filter(button.dataset.year);
    };

  if (!window.L) return;
  const atlas = find('.atlas');
  atlas.hidden = false;
  map = L.map(find('#map'), {
    scrollWheelZoom: false,
    zoomSnap: 0.25,
    zoomControl: false,
    maxZoom: 18,
  });
  markers = L.layerGroup().addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    maxZoom: 18,
  }).addTo(map);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  const home = L.control({ position: 'topleft' });
  home.onAdd = () => {
    const button = L.DomUtil.create('button', 'home');
    button.textContent = '⛶  ' + find('#map').dataset.home;
    button.onclick = fit;
    L.DomEvent.disableClickPropagation(button);
    return button;
  };
  home.addTo(map);
  map.on('zoomend', renderPins);
  root.querySelectorAll('.controls button').forEach((button, i) => {
    button.onclick = () => {
      const n = selected.images.length;
      photo = (photo + (i ? 1 : -1) + n) % n;
      updatePhoto();
    };
  });
  for (const place of places) {
    const card = place.card;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.onkeydown = (event) => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        card.click();
      }
    };
    card.onclick = (event) => {
      if (
        card.hasAttribute('href') &&
        (event.metaKey || event.ctrlKey || event.shiftKey)
      )
        return;
      event.preventDefault();
      map.setView(position(place), 11, { animate: false });
      show(place);
      atlas.scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
  }
  filter();
})();
