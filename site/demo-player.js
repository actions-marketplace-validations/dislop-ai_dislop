// Keep the controls below the frame so a paused terminal result stays readable.
const zh = document.documentElement.lang.startsWith("zh");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const resume = new WeakSet();
const visibility = new IntersectionObserver((entries) => {
  for (const { target: video, isIntersecting, intersectionRatio } of entries) {
    if (!isIntersecting) {
      if (!video.paused) resume.add(video);
      video.pause();
    } else if (intersectionRatio >= 0.35) {
      video.preload = "metadata";
      if (!motion.matches && video.closest("#demos") && (resume.delete(video) || !video.played.length)) {
        video.play().catch(() => {}); // Playback may require a click.
      }
    }
  }
}, { threshold: [0, 0.35] });

for (const video of document.querySelectorAll(".demo-media video")) {
  const box = video.parentElement;
  const controls = document.createElement("div");
  controls.className = "demo-controls";
  controls.innerHTML = '<button type="button"></button><input type="range" min="0" step="0.08" value="0"><span></span><button type="button"></button>';
  const [play, seek, time, expand] = controls.children;
  const clock = (seconds) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  function sync() {
    play.textContent = video.ended ? (zh ? "重播" : "Replay") : video.paused ? (zh ? "播放" : "Play") : (zh ? "暂停" : "Pause");
    if (!Number.isFinite(video.duration)) return;
    seek.max = video.duration;
    seek.value = video.currentTime;
    time.textContent = clock(video.currentTime) + " / " + clock(video.duration);
    seek.setAttribute("aria-valuetext", time.textContent);
  }
  function toggle() {
    if (video.paused) video.play();
    else video.pause();
  }
  video.addEventListener("click", toggle);
  play.addEventListener("click", toggle);
  seek.setAttribute("aria-label", zh ? "播放进度" : "Seek");
  seek.addEventListener("input", () => { video.currentTime = seek.valueAsNumber; });
  expand.textContent = zh ? "全屏" : "Full screen";
  expand.hidden = !document.fullscreenEnabled && !video.webkitEnterFullscreen;
  expand.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.fullscreenEnabled) box.requestFullscreen();
    else video.webkitEnterFullscreen();
  });
  box.addEventListener("fullscreenchange", () => {
    expand.textContent = document.fullscreenElement ? (zh ? "退出全屏" : "Exit full screen") : (zh ? "全屏" : "Full screen");
  });
  for (const event of ["play", "pause", "timeupdate", "loadedmetadata", "ended"]) video.addEventListener(event, sync);
  sync();
  box.append(controls);
  video.controls = false;
  visibility.observe(video);
}
