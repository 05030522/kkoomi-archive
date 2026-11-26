/* Existing memories remain the single source of truth for cards and map pins. */
(() => {
  'use strict';
  const archiveData = [
    { id: 'modak', title: '카페 모닥 남양주', area: '남양주', coords: [37.6321, 127.2405], img: 'KakaoTalk_20261106_130002081_02.jpg' },
    { id: 'muuido', title: '무의도 해상탐방로', area: '무의도', coords: [37.3820, 126.4168], img: 'KakaoTalk_20261106_130002081.jpg' },
    { id: 'mabuja', title: '마부자 생삼겹살', area: '서울', coords: [37.5606, 126.8335], img: 'KakaoTalk_20261106_130002081_01.jpg' },
    { id: 'november', title: '더노벰버라운지 하남', area: '하남', coords: [37.5521, 127.1932], img: 'KakaoTalk_20261106_130151473.jpg' },
    { id: 'okidoki', title: '홍대 오키도키 2호점', area: '홍대', coords: [37.550465, 126.9220186], img: 'hongdae-okidoki-2.jpg' }
  ];
  const $ = (id) => document.getElementById(id);
  const album = $('album-view');
  const mapView = $('map-view');
  const cards = $('photo-cards');
  const dots = $('gallery-dots');
  const filmstrip = $('map-filmstrip');
  const liveRegion = $('live-status');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 760px)');
  let map;
  let tileLayer;
  let selectedIndex = null;
  let galleryIndex = 0;
  let selectionSequence = 0;
  const markers = [];

  cards.innerHTML = archiveData.map((item, index) => `
    <li class="photo-item"><div class="photo-float"><button type="button" class="photo-card" data-place="${index}" aria-label="${item.title} 사진, 지도에서 이 장소 보기">
      <span class="photo-image"><img src="${item.img}" alt="${item.title}에서 남긴 꾸미가족의 추억" width="600" height="700" decoding="async" ${index < 2 ? 'fetchpriority="high"' : ''}><span class="photo-open">지도에서 이 순간 보기</span></span>
      <span class="photo-caption"><span class="photo-location"><svg class="icon" aria-hidden="true"><use href="#icon-pin"/></svg>${item.area}</span><span class="photo-title">${item.title}</span></span>
    </button></div></li>`).join('');
  dots.innerHTML = archiveData.map((item, index) => `<button class="gallery-dot" type="button" data-slide="${index}" aria-label="${item.title} 포토카드로 이동" aria-current="${index === 0}"></button>`).join('');
  filmstrip.innerHTML = archiveData.map((item, index) => `<button type="button" class="filmstrip-item" data-place="${index}" aria-label="${item.title} 지도에서 보기" aria-pressed="false" title="${item.title}"><img src="${item.img}" alt="" width="72" height="77" decoding="async"></button>`).join('');

  const winter = window.KkoomiWinter?.init({ snowCanvas: $('snow-canvas'), musicButton: $('music-button'), snowButton: $('snow-button'), liveRegion });
  if (!winter) { $('music-button').disabled = true; $('snow-button').disabled = true; $('music-hint').hidden = true; }
  document.addEventListener('click', event => {
    if (event.target.closest('#music-button, #snow-button')) return;
    winter?.startMusic();
  });
  function updateMusicHint() {
    const playing = $('music-button').getAttribute('aria-pressed') === 'true';
    let savedMute = false;
    try { savedMute = localStorage.getItem('kkoomi-winter-music') === 'off'; } catch (_) { /* Storage is optional. */ }
    const text = playing ? '지금 흐르는 음악 · Jingle Bells, Christmas music box' : savedMute ? '음표 버튼으로 크리스마스 오르골을 켜고 끌 수 있어요' : '첫 터치와 함께 크리스마스 오르골이 시작돼요';
    $('music-hint').innerHTML = `<svg class="icon" aria-hidden="true"><use href="#icon-music"/></svg>${text}`;
  }
  const musicObserver = new MutationObserver(updateMusicHint);
  musicObserver.observe($('music-button'), { attributes: true, attributeFilter: ['aria-pressed'] });
  updateMusicHint();

  function setView(view) {
    const isMap = view === 'map';
    document.body.dataset.view = view;
    album.hidden = isMap;
    mapView.hidden = !isMap;
    $('album-button').classList.toggle('is-active', !isMap);
    $('map-button').classList.toggle('is-active', isMap);
    $('album-button').setAttribute('aria-pressed', String(!isMap));
    $('map-button').setAttribute('aria-pressed', String(isMap));
    if (isMap) window.scrollTo(0, 0);
  }

  function initMap() {
    if (map) return true;
    if (!window.L) { $('map-error').hidden = false; return false; }
    map = L.map('map', { zoomControl: false, attributionControl: false, scrollWheelZoom: true, maxZoom: 16 }).setView([37.5, 126.9], 10);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);
    tileLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ' }).addTo(map);
    tileLayer.on('tileerror', () => { $('map-error').hidden = false; });
    tileLayer.on('tileload', () => { $('map-error').hidden = true; });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, pane: 'overlayPane' }).addTo(map);
    archiveData.forEach((item, index) => {
      const marker = L.marker(item.coords, {
        icon: L.divIcon({ className: 'memory-marker', iconSize: [49, 61], iconAnchor: [24, 61], html: `<div class="memory-pin"><img src="${item.img}" alt=""></div>` }),
        title: item.title, alt: item.title, keyboard: true, riseOnHover: true
      }).addTo(map);
      marker.bindTooltip(item.title, { className: 'memory-tooltip', direction: 'top', offset: [0, -60] });
      marker.on('click', () => selectPlace(index, false));
      marker.getElement()?.setAttribute('aria-label', `${item.title} 사진과 위치 보기`);
      markers.push(marker);
    });
    return true;
  }

  function setSelected(index) {
    selectedIndex = index;
    const item = archiveData[index];
    $('place-image-wrap').hidden = false;
    $('place-image').src = item.img;
    $('place-image').alt = `${item.title}에서 남긴 사진`;
    $('place-title').textContent = item.title;
    $('place-description').textContent = `${item.area}에서 함께한 우리의 순간`;
    $('place-coordinates').textContent = `${item.coords[0].toFixed(4)}° N · ${item.coords[1].toFixed(4)}° E`;
    filmstrip.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    markers.forEach((marker, i) => {
      marker.getElement()?.classList.toggle('is-selected', i === index);
      marker.setZIndexOffset(i === index ? 1000 : 0);
      marker.closeTooltip();
    });
    liveRegion.textContent = `${item.title}, 지도에서 선택했습니다.`;
  }

  function flyToSelected() {
    if (!map || selectedIndex === null) return;
    const item = archiveData[selectedIndex];
    map.stop();
    map.invalidateSize({ pan: false });
    const zoom = 14;
    // Place the selected pin in the open map area, clear of the details panel.
    const offset = mobile.matches ? L.point(0, 40) : L.point(-110, 0);
    const center = map.unproject(map.project(item.coords, zoom).add(offset), zoom);
    map.flyTo(center, zoom, { duration: reduceMotion.matches ? 0 : 1.65, animate: !reduceMotion.matches });
    markers[selectedIndex]?.openTooltip();
  }

  function selectPlace(index, moveFocus = true) {
    const sequence = ++selectionSequence;
    setView('map');
    setSelected(index);
    requestAnimationFrame(() => {
      if (sequence !== selectionSequence || mapView.hidden) return;
      if (initMap()) { setSelected(index); flyToSelected(); }
      if (moveFocus) $('place-title').focus({ preventScroll: true });
    });
  }

  function showAllPlaces() {
    const sequence = ++selectionSequence;
    setView('map');
    requestAnimationFrame(() => {
      if (sequence !== selectionSequence || mapView.hidden || !initMap()) return;
      map.stop();
      map.invalidateSize({ pan: false });
      const size = map.getSize();
      const shortScreen = size.y < 550;
      const topLeft = mobile.matches ? [35, shortScreen ? 85 : 180] : [310, 125];
      const bottomRight = mobile.matches ? [40, shortScreen ? 120 : 250] : [80, 140];
      // Always leave at least half of a short viewport available to the map.
      const verticalScale = Math.min(1, (size.y * 0.55) / (topLeft[1] + bottomRight[1]));
      const horizontalScale = Math.min(1, (size.x * 0.55) / (topLeft[0] + bottomRight[0]));
      map.fitBounds(archiveData.map(item => item.coords), {
        paddingTopLeft: [topLeft[0] * horizontalScale, topLeft[1] * verticalScale],
        paddingBottomRight: [bottomRight[0] * horizontalScale, bottomRight[1] * verticalScale],
        maxZoom: 10, animate: !reduceMotion.matches, duration: .8
      });
      selectedIndex = null;
      $('place-image-wrap').hidden = true;
      $('place-title').textContent = '함께 걸었던 다섯 곳';
      $('place-description').textContent = '아래 사진이나 지도 위의 사진을 골라보세요.';
      $('place-coordinates').textContent = '';
      filmstrip.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', 'false'));
      markers.forEach(marker => { marker.getElement()?.classList.remove('is-selected'); marker.setZIndexOffset(0); marker.closeTooltip(); });
      liveRegion.textContent = '다섯 장소를 한눈에 볼 수 있어요.';
    });
  }

  function showAlbum(restoreFocus = false) {
    ++selectionSequence;
    map?.stop();
    setView('album');
    if (restoreFocus && selectedIndex !== null) {
      const button = cards.querySelector(`[data-place="${selectedIndex}"]`);
      if (mobile.matches) scrollToCard(selectedIndex);
      button?.focus({ preventScroll: true });
    }
  }

  function scrollToCard(index) {
    const item = cards.children[index];
    if (!item) return;
    cards.scrollTo({ left: item.offsetLeft - (cards.clientWidth - item.offsetWidth) / 2, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  }
  cards.addEventListener('click', event => {
    const button = event.target.closest('[data-place]');
    if (button) selectPlace(Number(button.dataset.place));
  });
  filmstrip.addEventListener('click', event => {
    const button = event.target.closest('[data-place]');
    if (button) selectPlace(Number(button.dataset.place), false);
  });
  dots.addEventListener('click', event => {
    const button = event.target.closest('[data-slide]');
    if (button) scrollToCard(Number(button.dataset.slide));
  });
  let scrollTick = 0;
  cards.addEventListener('scroll', () => {
    if (scrollTick) return;
    scrollTick = requestAnimationFrame(() => {
      scrollTick = 0;
      const center = cards.scrollLeft + cards.clientWidth / 2;
      let nearest = 0;
      let distance = Infinity;
      [...cards.children].forEach((item, index) => {
        const currentDistance = Math.abs(item.offsetLeft + item.offsetWidth / 2 - center);
        if (currentDistance < distance) { distance = currentDistance; nearest = index; }
      });
      galleryIndex = nearest;
      [...dots.children].forEach((dot, index) => dot.setAttribute('aria-current', String(index === nearest)));
    });
  }, { passive: true });
  cards.addEventListener('keydown', event => {
    if (!mobile.matches || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(archiveData.length - 1, galleryIndex + (event.key === 'ArrowRight' ? 1 : -1)));
    scrollToCard(index);
    cards.querySelector(`[data-place="${index}"]`)?.focus({ preventScroll: true });
  });
  $('album-button').addEventListener('click', () => showAlbum());
  $('map-button').addEventListener('click', showAllPlaces);
  $('back-to-album').addEventListener('click', () => showAlbum(true));
  $('all-places-button').addEventListener('click', showAllPlaces);
  document.querySelector('.brand').addEventListener('click', event => { event.preventDefault(); showAlbum(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !mapView.hidden) showAlbum(true); });
  $('map-retry-button').addEventListener('click', () => {
    if (!window.L) { window.location.reload(); return; }
    $('map-error').hidden = true;
    if (!initMap()) return;
    tileLayer?.redraw();
    if (selectedIndex === null) showAllPlaces(); else flyToSelected();
  });
  window.addEventListener('resize', () => {
    if (map && !mapView.hidden) { map.invalidateSize({ pan: false }); if (selectedIndex !== null) flyToSelected(); }
  });
})();
