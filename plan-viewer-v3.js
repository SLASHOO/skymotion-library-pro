(() => {
  "use strict";
  if (window.__SM_PLAN_VIEWER_V3__) return;
  window.__SM_PLAN_VIEWER_V3__ = true;

  const FALLBACK_THUMB = "https://skymotion-cdn.b-cdn.net/thumb.jpg";
  const RESULT_VIDEO_FALLBACK = "https://skymotion-cdn.b-cdn.net/1.mp4";
const root = document.getElementById("sm-plan-v3-root");
  const modal = document.getElementById("spv3Modal");
  const backdrop = document.getElementById("spv3Backdrop");
  const closeBtn = document.getElementById("spv3Close");
  const viewport = document.getElementById("spv3Viewport");
  const track = document.getElementById("spv3Track");
  const dots = document.getElementById("spv3Dots");

  if (!modal || !backdrop || !closeBtn || !viewport || !track || !dots) return;

  function emit(name, detail = {}) {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }

  let currentPlan = null;
  let currentAllItems = [];
  let suspendedPlanState = null;
  let activeSlide = 0;
  let totalSlides = 0;
  let cleanupFns = [];
  let navLocked = false;

  function setPlanViewportHeight() {
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--sm-plan-vh", `${vh}px`);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function normalizeUrl(value) {
    const s = String(value ?? "").trim();
    return s || "";
  }

  function firstFilled(...values) {
    for (const value of values) {
      if (value === 0) return value;
      if (value === false) return value;
      if (value != null && String(value).trim() !== "") return value;
    }
    return "";
  }

  function pickThumb(...candidates) {
    for (const item of candidates) {
      const url = normalizeUrl(item);
      if (url) return url;
    }
    return FALLBACK_THUMB;
  }

  function setBodyLock(locked) {
    document.documentElement.style.overflow = locked ? "hidden" : "";
    document.body.style.overflow = locked ? "hidden" : "";
  }

  function clearCleanup() {
    cleanupFns.forEach((fn) => {
      try { fn(); } catch (_) {}
    });
    cleanupFns = [];
  }

  function attachImgFallback(root) {
    if (!root) return;

    root.querySelectorAll("img").forEach((img) => {
      const src = normalizeUrl(img.getAttribute("src"));
      if (!src) img.src = FALLBACK_THUMB;

      img.addEventListener("error", () => {
        if (img.dataset.smFallbackApplied === "1") return;
        img.dataset.smFallbackApplied = "1";
        img.src = FALLBACK_THUMB;
      }, { once: true });
    });
  }

  function getMoveId(item) {
    return (
      item?.id ||
      item?.guid ||
      item?.bunny_video_id ||
      item?.slug ||
      item?.videoUrl ||
      item?.video_url ||
      `${item?.title || ""}|${item?.duration || ""}`
    );
  }

  function normalizeMoveKey(s) {
    return String(s || "").trim().toLowerCase();
  }

  // move_ref today is a plain move NAME (real move GUIDs aren't wired into
  // the plan data yet). Matches by id/GUID first — so this keeps working
  // once real refs switch to GUIDs — then falls back to a normalized title
  // match for the current name-based refs.
  function getMoveByRef(allItems, moveRef) {
    if (!Array.isArray(allItems) || !moveRef) return null;
    const ref = String(moveRef);
    const refKey = normalizeMoveKey(moveRef);
    return (
      allItems.find((item) => String(getMoveId(item)) === ref) ||
      allItems.find((item) => normalizeMoveKey(item?.title) === refKey) ||
      null
    );
  }

  function getStepMoveRef(step = {}) {
    return firstFilled(
      step?.move_ref,
      step?.moveRef,
      step?.move_id,
      step?.moveId
    );
  }

  function getPlanCover(plan) {
    return pickThumb(
      plan?.thumb?.a,
      plan?.thumb_a,
      plan?.steps?.[0]?.poster,
      plan?.steps?.[0]?.thumb,
      plan?.thumb,
      FALLBACK_THUMB
    );
  }

  function getPlanIntroVideoGuid(plan) {
    const iv = plan?.intro_video;
    if (!iv) return null;
    const isPhone = window.matchMedia && window.matchMedia("(max-width:640px)").matches;
    return (isPhone ? iv.mobile_id : iv.desktop_id) || iv.desktop_id || iv.mobile_id || null;
  }

  // Resolves the signed Bunny Stream URL for a plan's intro_video (desktop or
  // mobile GUID, picked by viewport) and injects it into the already-rendered
  // #spv3ResultVideo element. Lazy: only called for the plan slide actually
  // being shown, never eagerly for the whole catalog. Falls back to whatever
  // poster is already showing if the signed URL can't be resolved (no
  // Memberstack session locally, network error, etc.) rather than breaking
  // the slide.
  async function resolveResultVideo() {
    const video = document.getElementById("spv3ResultVideo");
    if (!video) return;

    // The poster shows immediately; a small spinner over it signals that the
    // real intro video is still loading (see buildResultSlide's .spv3Result__loader).
    // Hidden the moment the video can actually play — not on a fixed timer —
    // so it never waits longer than the real network/auth round trip needs,
    // and never gets stuck if playback fails (error also clears it).
    const resultEl = video.closest(".spv3Result");
    const clearLoading = () => resultEl?.classList.add("is-video-ready");
    video.addEventListener("canplay", clearLoading, { once: true });
    video.addEventListener("error", clearLoading, { once: true });
    // Safety net: never leave the spinner spinning forever if something
    // wedges (slow network, stalled auth) without an error event.
    const safetyTimer = setTimeout(clearLoading, 8000);
    cleanupFns.push(() => {
      clearTimeout(safetyTimer);
      video.removeEventListener("canplay", clearLoading);
      video.removeEventListener("error", clearLoading);
    });

    const guid = video.getAttribute("data-intro-guid");
    if (!guid) return;

    try {
      const cleanup = await window.SMLibraryPlayback?.attachSource(video, guid);
      if (!video.isConnected) {
        // The plan was closed or replaced while the stream was connecting: tear it
        // down now, otherwise this detached element keeps playing sound.
        if (typeof cleanup === "function") {
          try { cleanup(); } catch (_) {}
        }
        hardStopVideo(video, { reset: true, mute: true });
        return;
      }
      if (typeof cleanup === "function") cleanupFns.push(cleanup);
    } catch (e) {
      console.warn("[plan-viewer] could not attach intro_video playback for", guid, e);
      emit("sm:playback_error", { status: e?.status || e?.message || "unknown", title: currentPlan?.title || "" });
      clearLoading();
    }
  }

  function getPlanFinalVideo(plan) {
    return (
      normalizeUrl(
        firstFilled(
          plan?.result_video,
          plan?.resultVideo,
          plan?.final?.videoUrl,
          plan?.final?.video_url,
          plan?.final?.video
        )
      ) || RESULT_VIDEO_FALLBACK
    );
  }

  function getStepPoster(plan, step, move) {
    return pickThumb(
      step?.poster,
      step?.thumb,
      move?.thumb,
      move?.poster,
      move?.thumb_a,
      move?.image,
      plan?.thumb?.a,
      plan?.thumb_a,
      plan?.thumb?.b,
      plan?.thumb_b,
      FALLBACK_THUMB
    );
  }

  function getStepMoveUrl(step, move) {
    return normalizeUrl(
      firstFilled(
        step?.videoUrl,
        step?.video_url,
        step?.previewUrl,
        step?.preview_url,
        move?.videoUrl,
        move?.video_url
      )
    );
  }

  function toShotName(value, fallback = "Shot") {
    const s = String(value || "").trim();
    return s || fallback;
  }

  function formatSec(value) {
    const n = Number(value || 0);
    if (!Number.isFinite(n) || n <= 0) return "";
    return `${n.toFixed(1)}s`;
  }

  function formatTimecode(sec) {
    const total = Math.max(0, Number(sec) || 0);
    const m = Math.floor(total / 60);
    return `${m}:${(total - m * 60).toFixed(1).padStart(4, "0")}`;
  }

  function hardStopVideo(video, { reset = true, mute = true } = {}) {
    if (!video) return;

    try { video.pause(); } catch (_) {}

    if (mute) {
      try {
        video.muted = true;
        video.defaultMuted = true;
        video.setAttribute("muted", "");
      } catch (_) {}
    }

    if (reset) {
      try { video.currentTime = 0; } catch (_) {}
    }
  }

  function normalizeTransitionName(value) {
    const raw = String(value || "").trim();
    if (!raw) return "Hard Cut";

    const key = raw
      .toLowerCase()
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const map = {
      "cut": "Hard Cut",
      "hard cut": "Hard Cut",
      "hardcut": "Hard Cut",
      "dissolve": "Cross Dissolve",
      "cross dissolve": "Cross Dissolve",
      "crossdissolve": "Cross Dissolve",
      "fade": "Fade Out",
      "fade out": "Fade Out",
      "fadeout": "Fade Out",
      "fade in": "Fade In",
      "fadein": "Fade In",
      "whip pan": "Whip Pan",
      "whippan": "Whip Pan",
      "speed ramp": "Speed Ramp",
      "speedramp": "Speed Ramp",
      "match cut": "Match Cut",
      "matchcut": "Match Cut",
      "dip to black": "Dip To Black",
      "diptoblack": "Dip To Black",
      "none": "Hard Cut"
    };

    return map[key] || raw;
  }

  function getTransitionBadgeLabel(value) {
    const full = normalizeTransitionName(value);

    const shortMap = {
      "Hard Cut": "HARD CUT",
      "Cross Dissolve": "DISSOLVE",
      "Fade Out": "FADE OUT",
      "Fade In": "FADE IN",
      "Whip Pan": "WHIP PAN",
      "Speed Ramp": "SPEED RAMP",
      "Match Cut": "MATCH CUT",
      "Dip To Black": "DIP TO BLACK"
    };

    return shortMap[full] || full.toUpperCase();
  }

  function normalizeShotName(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";

    const key = raw
      .toLowerCase()
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const map = {
      "orbit": "Orbit",
      "raise up": "Raise Up",
      "move gimbal up": "Move + Gimbal Up",
      "gimbal reveal": "Gimbal Reveal",
      "move + gimbal reveal": "Move + Gimbal Reveal",
      "move + gimbal up": "Move + Gimbal Up",
      "take off": "Take Off",
      "top down": "Top Down",
      "push out": "Push Out",
      "3 directions": "3 Directions",
      "3 directions move": "3 Directions Move"
    };

    return map[key] || raw;
  }

  function getStepTransition(step = {}, edit = {}, move = {}) {
    return normalizeTransitionName(
      firstFilled(
        step?.transition,
        step?.transition_name,
        step?.transitionName,
        step?.cut,
        edit?.transition,
        edit?.transition_name,
        edit?.transitionName,
        edit?.cut,
        move?.transition,
        move?.transition_name,
        move?.transitionName
      )
    );
  }

  function getStepShortName(step = {}, edit = {}, move = {}, index = 0) {
    return toShotName(
      stripFileExtension(normalizeShotName(
        firstFilled(
          step?.short_title,
          step?.shortTitle,
          edit?.short_title,
          edit?.shortTitle,
          // In the real catalog edit.type is the move's id (a UUID), not a name.
          /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(edit?.type || "")) ? "" : edit?.type,
          step?.timeline_title,
          step?.timelineTitle,
          move?.short_title,
          move?.shortTitle,
          move?.title,
          step?.title
        )
      )),
      `Shot ${index + 1}`
    );
  }

  // Catalog move titles carry the source file name ("Tilt Reveal.mp4").
  function stripFileExtension(name) {
    return String(name || "").replace(/\.(mp4|mov|m4v)$/i, "");
  }

  function getStepTitle(step = {}, edit = {}, move = {}, index = 0) {
    return toShotName(
      firstFilled(
        step?.title,
        step?.name,
        step?.label,
        edit?.title,
        edit?.name,
        normalizeShotName(move?.title),
        move?.name,
        getStepShortName(step, edit, move, index)
      ),
      `Shot ${index + 1}`
    );
  }

  function getStepTip(step = {}, edit = {}, move = {}) {
    return firstFilled(
      step?.example_edit,
      step?.example,
      step?.tip,
      step?.hint,
      edit?.tip,
      edit?.example,
      edit?.hint,
      move?.tip,
      move?.example
    );
  }

  function getStepNote(step = {}, edit = {}, move = {}) {
    return firstFilled(
      step?.note,
      step?.description,
      edit?.note,
      edit?.description,
      move?.note,
      move?.description
    );
  }

  function findEditShotForStep(plan, step, index) {
    const editShots = Array.isArray(plan?.edit?.shots) ? plan.edit.shots : [];
    const ref = Number(
      firstFilled(
        step?.shot_ref,
        step?.shotRef,
        step?.shot,
        index + 1
      )
    );

    return (
      editShots.find((item) => {
        return Number(
          firstFilled(item?.n, item?.shot_ref, item?.shotRef, item?.shot)
        ) === ref;
      }) || null
    );
  }

  function setOpen(isOpen) {
    modal.setAttribute("aria-hidden", isOpen ? "false" : "true");
    setBodyLock(isOpen);
  }

  function closeModal() {
    if (currentPlan) {
      emit("sm:plan_closed", {
        item_id: currentPlan?.id || "",
        item_type: "plan",
        title: currentPlan?.title || "Cinematic Plan",
        last_slide_index: activeSlide
      });
    }

    const resultVideo = document.getElementById("spv3ResultVideo");
    hardStopVideo(resultVideo, { reset: true, mute: true });

    clearCleanup();
    setOpen(false);
    track.innerHTML = "";
    dots.innerHTML = "";
    currentPlan = null;
    currentAllItems = [];
    activeSlide = 0;
    totalSlides = 0;
    navLocked = false;
  }

  function buildDots() {
    dots.innerHTML = "";

    for (let i = 0; i < totalSlides; i += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `spv3Dot${i === activeSlide ? " is-active" : ""}`;
      btn.dataset.slide = String(i);
      btn.setAttribute("aria-label", `Go to slide ${i + 1}`);
      dots.appendChild(btn);
    }
  }

  function bindDotsOnly() {
    Array.from(dots.querySelectorAll(".spv3Dot")).forEach((btn) => {
      btn.onclick = () => goTo(Number(btn.dataset.slide || "0"), true);
    });
  }

  function syncPlanMedia() {
    const resultVideo = document.getElementById("spv3ResultVideo");
    if (!resultVideo) return;

    const isResultSlide = activeSlide === 0;

    if (isResultSlide) {
      try {
        resultVideo.muted = false;
        resultVideo.defaultMuted = false;
        resultVideo.removeAttribute("muted");
        resultVideo.volume = 1;
      } catch (_) {}

      playWithSoundOrMuted(resultVideo);
    } else {
      hardStopVideo(resultVideo, { reset: true, mute: true });
    }
  }

  function renderSlides() {
    const slides = Array.from(track.querySelectorAll(".spv3__slide"));
    slides.forEach((slide, index) => {
      slide.classList.toggle("is-active", index === activeSlide);
    });
    modal.classList.toggle("is-on-result", activeSlide === 0);
    buildDots();
    bindDotsOnly();
    syncPlanMedia();
    centerActiveTimelineClip(slides[activeSlide]);
  }

  // The timeline scrolls horizontally; keep the current shot's clip in view.
  function centerActiveTimelineClip(slide) {
    requestAnimationFrame(() => {
      const clip = slide?.querySelector(".spv3TimelineFlow__clip.is-active");
      const scroller = clip?.closest(".spv3TimelineFlow__scroller");
      if (!clip || !scroller) return;
      scroller.scrollLeft = Math.max(0, clip.offsetLeft - (scroller.clientWidth - clip.offsetWidth) / 2);
    });
  }

  function lockNavTemporarily() {
    navLocked = true;
    window.setTimeout(() => {
      navLocked = false;
    }, 260);
  }

  function goTo(index, animate = true) {
    const next = Math.max(0, Math.min(totalSlides - 1, Number(index || 0)));
    if (next === activeSlide) return;
    if (navLocked && animate) return;

    activeSlide = next;

    emit("sm:plan_slide_changed", {
      item_id: currentPlan?.id || "",
      item_type: "plan",
      title: currentPlan?.title || "Cinematic Plan",
      slide_index: activeSlide,
      slide_type: activeSlide === 0 ? "result" : "step"
    });

    if (animate) lockNavTemporarily();
    renderSlides();
  }

  function goNext() {
    if (activeSlide < totalSlides - 1) goTo(activeSlide + 1, true);
  }

  function goPrev() {
    if (activeSlide > 0) goTo(activeSlide - 1, true);
  }

  function getTimelineShots(plan, allItems = []) {
    const steps = Array.isArray(plan?.steps) ? plan.steps : [];

    return steps.map((step, index) => {
      const edit = findEditShotForStep(plan, step, index);
      const move = getMoveByRef(allItems, getStepMoveRef(step)) || null;

      const ref = Number(
        firstFilled(
          step?.shot_ref,
          step?.shotRef,
          edit?.n,
          index + 1
        )
      );

      return {
        index,
        ref,
        title: getStepTitle(step, edit, move, index),
        shortName: getStepShortName(step, edit, move, index),
        // Only the real edit length of the shot (edit.dur_s). Without it no seconds are shown:
        // the move's own video length (~30 s lesson) is not how long the shot runs in the cut.
        dur: Number(edit?.dur_s) > 0 ? Number(edit.dur_s) : 0,
        tip: getStepTip(step, edit, move),
        note: getStepNote(step, edit, move),
        transition: getStepTransition(step, edit, move),
        fx: Array.isArray(edit?.fx) ? edit.fx.filter(Boolean) : [],
        // Pro notes for the shot card: why the shot sits here, how to fly it, how it is cut.
        why: String(edit?.why || "").trim(),
        how: String(edit?.how || "").trim(),
        editNote: String(edit?.edit_note || "").trim(),
        hasCutLength: Number.isFinite(Number(edit?.dur_s)) && Number(edit?.dur_s) > 0,
        repeat: Math.max(1, Math.floor(Number(edit?.repeat) || 1)),
        powered: firstFilled(
          step?.powered,
          step?.powered_by,
          step?.poweredBy,
          plan?.powered,
          plan?.powered_by,
          plan?.poweredBy,
          "Powered by SkyMotion"
        )
      };
    });
  }

  function buildTimeline(plan, activeStepIndex) {
    const shots = getTimelineShots(plan, currentAllItems);
    const endTransition = String(plan?.edit?.end_transition || "").trim();

    function getClipTone(name = "", index = 0) {
      const s = String(name).toLowerCase();

      if (s.includes("orbit") || s.includes("spin") || s.includes("circle")) return "violet";
      if (s.includes("rise") || s.includes("reveal") || s.includes("fly") || s.includes("landscape")) return "gold";
      if (s.includes("gimbal") || s.includes("top") || s.includes("down") || s.includes("technical")) return "blue";

      return ["violet", "gold", "blue"][index % 3];
    }

    const timelineHtml = shots.map((shot, index) => {
      const tone = getClipTone(shot.shortName, index);
      const dur = Math.max(Number(shot.dur || 3), 2.5);
      const width = Math.max(210, Math.round(dur * 30));

      const clip = `
        <div
          class="spv3TimelineFlow__clip spv3TimelineFlow__clip--${tone} ${index === activeStepIndex ? "is-active" : ""}${shot.why ? " has-notes" : ""}"
          style="width:${width}px"
          data-spv3-shot="${index + 1}"
          ${shot.why ? `role="button" tabindex="0" aria-label="${escapeHtml(shot.shortName)}: show shot details"` : ""}
        >
          <span class="spv3TimelineFlow__num">${String(index + 1).padStart(2, "0")}</span>
          <span class="spv3TimelineFlow__name">${escapeHtml(shot.shortName)}${shot.repeat > 1 ? ` ×${shot.repeat}` : ""}</span>
          <span class="spv3TimelineFlow__dur">${formatSec(shot.dur)}</span>
        </div>
      `;

      if (index === shots.length - 1) {
        if (!endTransition) return clip;
        return `
          ${clip}
          <div class="spv3TimelineFlow__cut spv3TimelineFlow__cut--end">
            <span class="spv3TimelineFlow__transition ${index === activeStepIndex ? "is-active" : ""}">
              ${escapeHtml(getTransitionBadgeLabel(endTransition))}
            </span>
          </div>
        `;
      }

      const nextTransition = getTransitionBadgeLabel(
        shots[index + 1]?.transition || shot.transition || "Hard Cut"
      );
      const isTransitionActive = index === activeStepIndex || index === activeStepIndex - 1;

      return `
        ${clip}
        <div class="spv3TimelineFlow__cut">
          <span class="spv3TimelineFlow__transition ${isTransitionActive ? "is-active" : ""}">
            ${escapeHtml(nextTransition)}
          </span>
        </div>
      `;
    }).join("");

    // Cut timecodes (in–out in the final video) are only shown when every shot has a
    // real edit length; otherwise the move's own duration would give false timecodes.
    let timecode = "";
    if (shots.length && shots.every((s) => s.hasCutLength)) {
      const start = shots.slice(0, activeStepIndex).reduce((sum, s) => sum + Number(s.dur || 0), 0);
      const end = start + Number(shots[activeStepIndex]?.dur || 0);
      timecode = `${formatTimecode(start)}–${formatTimecode(end)}`;
    }
    const activeShot = shots[activeStepIndex] || {};
    const activeFx = activeShot.fx || [];
    const fxParts = [timecode, ...activeFx].filter(Boolean);
    let fxHtml = fxParts.length
      ? `<div class="spv3Montage__fx">${fxParts.map(escapeHtml).join(" · ")}</div>`
      : "";
    // Shots with pro notes: only "Tap for details" on the left (it opens the card, as does tapping a shot);
    // the timecode is shown on the card itself.
    if (activeShot.why) {
      fxHtml = `
        <div class="spv3Montage__fx spv3Montage__fx--info">
          <button class="spv3InfoLine__hint has-notes" type="button" data-spv3-shot="${activeStepIndex + 1}">Tap for details</button>
        </div>
      `;
    }

    return `
      <div class="spv3Montage">
        <div class="spv3TimelineFlow">
          <div class="spv3TimelineFlow__label">Video Timeline</div>
          <div class="spv3TimelineFlow__scroller">
            <div class="spv3TimelineFlow__track">
              ${timelineHtml}
            </div>
          </div>
        </div>
        ${fxHtml}
      </div>
    `;
  }

  // Low landscape phones: a slim bar instead of the timeline panel and the dots —
  // "02 Push In · 2.3s" + the cut that follows, and one segment per shot (tap = go to that shot).
  function buildSegBar(plan, activeStepIndex) {
    const shots = getTimelineShots(plan, currentAllItems);
    if (!shots.length) return "";
    const shot = shots[activeStepIndex] || shots[0];
    const endTransition = String(plan?.edit?.end_transition || "").trim();
    const nextLabel = activeStepIndex < shots.length - 1
      ? getTransitionBadgeLabel(shots[activeStepIndex + 1]?.transition || shot.transition || "Hard Cut")
      : (endTransition ? getTransitionBadgeLabel(endTransition) : "");
    const segs = shots.map((s, i) => `
        <button class="spv3Seg__b${i < activeStepIndex ? " is-done" : ""}${i === activeStepIndex ? " is-active" : ""}" type="button" data-spv3-seg="${i + 1}" aria-label="Shot ${i + 1}: ${escapeHtml(s.shortName)}"${i === activeStepIndex ? ' aria-current="true"' : ""}></button>`).join("");
    return `
      <div class="spv3Seg">
        <div class="spv3Seg__info">
          <span class="spv3Seg__now"><b>${String(activeStepIndex + 1).padStart(2, "0")}</b> ${escapeHtml(shot.shortName)}${shot.dur ? ` <i>· ${escapeHtml(formatSec(shot.dur))}</i>` : ""}</span>
          ${nextLabel ? `<span class="spv3Seg__next">${escapeHtml(nextLabel)} ›</span>` : ""}
        </div>
        <div class="spv3Seg__bar">${segs}</div>
      </div>
    `;
  }

  function buildResultSlide(plan) {
    const title = firstFilled(
      plan?.title,
      plan?.name,
      plan?.label,
      plan?.final?.title,
      "Cinematic Plan"
    );

    const poster = pickThumb(
      plan?.final?.poster,
      plan?.final?.thumb,
      getPlanCover(plan)
    );

    const introGuid = getPlanIntroVideoGuid(plan);
    const videoUrl = introGuid ? "" : getPlanFinalVideo(plan);

    return `
      <section class="spv3__slide">
        <div class="spv3Result">
          <video
            class="spv3Result__video"
            id="spv3ResultVideo"
            loop
            playsinline
            webkit-playsinline
            preload="metadata"
            poster="${escapeHtml(poster)}"
            ${introGuid ? `data-intro-guid="${escapeHtml(introGuid)}"` : ""}
          >
            ${videoUrl ? `<source src="${escapeHtml(videoUrl)}" type="video/mp4">` : ""}
          </video>

          <div class="spv3Result__loader" aria-hidden="true">
            <span class="spv3Result__loaderText">Loading video…</span>
          </div>

          <div class="spv3Result__overlay">
            <h2 class="spv3Result__title">${escapeHtml(title)}</h2>
          </div>
        </div>
      </section>
    `;
  }

  function buildStepSlide(plan, allItems, stepIndex) {
    const steps = Array.isArray(plan?.steps) ? plan.steps : [];
    const step = steps[stepIndex] || {};
    const edit = findEditShotForStep(plan, step, stepIndex);
    const move = getMoveByRef(allItems, getStepMoveRef(step));

    const title = getStepTitle(step, edit, move, stepIndex);
    const powered = firstFilled(
      step?.powered,
      step?.powered_by,
      step?.poweredBy,
      plan?.powered,
      plan?.powered_by,
      plan?.poweredBy,
      "Powered by SkyMotion"
    );

    const poster = getStepPoster(plan, step, move);
    const moveUrl = getStepMoveUrl(step, move);
    const moveRef = getStepMoveRef(step);

    // Shot card (opened with Details): dims the video and shows Why / How / Edit as large text.
    const shots = getTimelineShots(plan, allItems);
    const shot = shots[stepIndex] || {};
    let infoHtml = "";
    if (shot.why || shot.how || shot.editNote) {
      let meta = `Shot ${stepIndex + 1} of ${shots.length}`;
      if (shots.length && shots.every((s) => s.hasCutLength)) {
        const start = shots.slice(0, stepIndex).reduce((sum, s) => sum + Number(s.dur || 0), 0);
        meta += ` · ${formatTimecode(start)}–${formatTimecode(start + Number(shot.dur || 0))}`;
      }
      const block = (label, text) => text
        ? `<div class="spv3Info__col"><p class="spv3Info__lbl">${label}</p><p class="spv3Info__txt">${escapeHtml(text)}</p></div>`
        : "";
      infoHtml = `
        <div class="spv3Info" aria-hidden="true">
          <div class="spv3Info__in">
            <div class="spv3Info__head">
              <div class="spv3Info__meta">${escapeHtml(meta)}</div>
            </div>
            <div class="spv3Info__grid">
              ${block("Why here", shot.why)}
              ${block("How to shoot", shot.how)}
              ${block("Edit", shot.editNote)}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <section class="spv3__slide">
        <div class="spv3Step">
          <div class="spv3Step__top">
            <img
              class="spv3Step__poster"
              src="${escapeHtml(poster)}"
              alt="${escapeHtml(title)}"
            />

            <div class="spv3Step__overlay">
              <h2 class="spv3Step__title">${escapeHtml(title)}</h2>
              <div class="spv3Step__powered">${escapeHtml(powered)}</div>
            </div>

            <button
              class="spv3PlayBtn"
              type="button"
              data-move-url="${escapeHtml(moveUrl)}"
              data-move-ref="${escapeHtml(moveRef)}"
              data-move-title="${escapeHtml(title)}"
              aria-label="Open move video"
            >
              <span class="spv3PlayIcon"></span>
            </button>

            ${infoHtml}
          </div>

          <div class="spv3Step__bottom">
            ${buildSegBar(plan, stepIndex)}
            ${buildTimeline(plan, stepIndex)}
          </div>
        </div>
      </section>
    `;
  }

  function buildSlides(plan, allItems) {
    const steps = Array.isArray(plan?.steps) ? plan.steps : [];
    const html = [
      buildResultSlide(plan),
      ...steps.map((_, index) => buildStepSlide(plan, allItems, index))
    ].join("");

    track.innerHTML = html;
    attachImgFallback(track);
    resolveResultVideo();
  }

  function openMoveFromButton(btn) {
    if (!btn) return;

    const moveRef = btn.getAttribute("data-move-ref") || "";
    const moveTitle = btn.getAttribute("data-move-title") || "Move video";
    const directUrl = normalizeUrl(btn.getAttribute("data-move-url") || "");
    const move = getMoveByRef(currentAllItems, moveRef);

    emit("sm:plan_step_video_opened", {
      item_id: currentPlan?.id || "",
      item_type: "plan",
      title: currentPlan?.title || "Cinematic Plan",
      move_ref: moveRef || "",
      move_title: moveTitle || "Move video",
      slide_index: activeSlide
    });

    const payload = move || {
      id: moveRef || directUrl,
      title: moveTitle,
      videoUrl: directUrl,
      video_url: directUrl,
      thumb: FALLBACK_THUMB,
      duration: ""
    };

    suspendedPlanState = {
      plan: currentPlan,
      allItems: currentAllItems,
      activeSlide
    };

    modal.setAttribute("aria-hidden", "true");
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    // The plan's own moves in shot order: Prev/Next in the player walk through this plan,
    // not through the library list.
    const planSteps = Array.isArray(currentPlan?.steps) ? currentPlan.steps : [];
    const planMoves = planSteps.map((step) => getMoveByRef(currentAllItems, getStepMoveRef(step)) || null);
    const planStepIndex = Math.max(0, activeSlide - 1);

    setTimeout(() => {
      window.dispatchEvent(new CustomEvent("sm:open-move-player", {
        detail: { move: payload, planMoves, planStepIndex }
      }));
    }, 20);
  }

  function isInteractiveScrollArea(target) {
    return !!target.closest(".spv3TimelineFlow__scroller");
  }

  async function tryPlayResultVideo(video) {
    if (!video) return;

    const isResultSlide = activeSlide === 0;

    video.loop = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");

    if (!isResultSlide) {
      hardStopVideo(video, { reset: true, mute: true });
      return;
    }

    try {
      video.muted = false;
      video.defaultMuted = false;
      video.removeAttribute("muted");
      video.volume = 1;
    } catch (_) {}

    await playWithSoundOrMuted(video);
  }

  // Browsers (iOS Safari first) refuse to start video WITH sound once the tap
  // that opened the plan is gone — and the intro starts only after the signed
  // URL + stream are ready, seconds later. Without a fallback the slide just
  // sits on its poster with no controls. So: try with sound; if blocked, start
  // muted (always allowed) and give the sound back on the viewer's next tap.
  async function playWithSoundOrMuted(video) {
    try {
      await video.play();
      return;
    } catch (err) {
      if (!err || err.name !== "NotAllowedError") {
        console.warn("[SPV3] result video play failed:", err);
        return;
      }
    }
    try {
      video.muted = true;
      await video.play();
    } catch (err) {
      console.warn("[SPV3] result video muted play failed:", err);
      return;
    }
    const unmute = () => {
      try { video.muted = false; video.defaultMuted = false; video.volume = 1; } catch (_) {}
    };
    document.addEventListener("pointerdown", unmute, { once: true, capture: true });
    cleanupFns.push(() => document.removeEventListener("pointerdown", unmute, true));
  }

  function bindSlideEvents() {
    const resultVideo = document.getElementById("spv3ResultVideo");
    const playButtons = Array.from(track.querySelectorAll(".spv3PlayBtn"));

    if (resultVideo) {
      let resultStartedTracked = false;

      const onLoaded = () => {
        tryPlayResultVideo(resultVideo);
      };

      const onPlay = () => {
        if (resultStartedTracked) return;
        resultStartedTracked = true;

        emit("sm:plan_result_video_started", {
          item_id: currentPlan?.id || "",
          item_type: "plan",
          title: currentPlan?.title || "Cinematic Plan"
        });
      };

      resultVideo.addEventListener("loadedmetadata", onLoaded);
      resultVideo.addEventListener("loadeddata", onLoaded);
      resultVideo.addEventListener("canplay", onLoaded);
      resultVideo.addEventListener("play", onPlay);

      cleanupFns.push(() => {
        resultVideo.removeEventListener("loadedmetadata", onLoaded);
        resultVideo.removeEventListener("loadeddata", onLoaded);
        resultVideo.removeEventListener("canplay", onLoaded);
        resultVideo.removeEventListener("play", onPlay);
        hardStopVideo(resultVideo, { reset: true, mute: true });
      });
    }

    playButtons.forEach((btn) => {
      const onClick = () => openMoveFromButton(btn);
      btn.addEventListener("click", onClick);
      cleanupFns.push(() => btn.removeEventListener("click", onClick));
    });

    bindDotsOnly();
  }

  function openPlan(plan, allItems = []) {
    if (root && root.parentElement !== document.body) {
  document.body.appendChild(root);
}
    clearCleanup();

    currentPlan = plan;
    currentAllItems = Array.isArray(allItems) ? allItems : [];
    totalSlides = 1 + (Array.isArray(plan?.steps) ? plan.steps.length : 0);
    activeSlide = 0;
    navLocked = false;
    modal.classList.remove("is-info-open");

    setPlanViewportHeight();
    window.scrollTo(0, 0);

    emit("sm:plan_viewer_opened", {
      item_id: plan?.id || "",
      item_type: "plan",
      title: plan?.title || "Cinematic Plan",
      slides_count: totalSlides
    });

    buildSlides(plan, currentAllItems);
    setOpen(true);
    renderSlides();
    bindSlideEvents();

    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let deltaY = 0;
    let isTracking = false;
    let swipeTriggered = false;

    const onBackdropClick = () => closeModal();
    // The main ✕ (and Escape) first closes an open shot card, and only then the plan.
    const closeCardOrPlan = () => {
      if (modal.classList.contains("is-info-open")) setInfoOpen(false);
      else closeModal();
    };
    const onCloseClick = () => closeCardOrPlan();

    const onKeyDown = (e) => {
      if (modal.getAttribute("aria-hidden") !== "false") return;
      if (e.key === "Escape") closeCardOrPlan();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
    };

    const onTouchStart = (e) => {
      if (isInteractiveScrollArea(e.target)) {
        isTracking = false;
        return;
      }

      const t = e.touches?.[0];
      if (!t) return;

      startX = t.clientX;
      startY = t.clientY;
      deltaX = 0;
      deltaY = 0;
      isTracking = true;
      swipeTriggered = false;
    };

    const onTouchMove = (e) => {
      if (!isTracking || swipeTriggered) return;

      const t = e.touches?.[0];
      if (!t) return;

      deltaX = t.clientX - startX;
      deltaY = t.clientY - startY;

      if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
        e.preventDefault();
      }
    };

    const onTouchEnd = () => {
      if (!isTracking || swipeTriggered) {
        isTracking = false;
        return;
      }

      if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
        swipeTriggered = true;
        if (deltaX < 0) goNext();
        else goPrev();
      }

      isTracking = false;
      startX = 0;
      startY = 0;
      deltaX = 0;
      deltaY = 0;
    };

    backdrop.addEventListener("click", onBackdropClick);
    closeBtn.addEventListener("click", onCloseClick);
    window.addEventListener("keydown", onKeyDown);

    viewport.addEventListener("touchstart", onTouchStart, { passive: true });
    viewport.addEventListener("touchmove", onTouchMove, { passive: false });
    viewport.addEventListener("touchend", onTouchEnd, { passive: true });
    viewport.addEventListener("touchcancel", onTouchEnd, { passive: true });

    cleanupFns.push(() => backdrop.removeEventListener("click", onBackdropClick));
    cleanupFns.push(() => closeBtn.removeEventListener("click", onCloseClick));
    cleanupFns.push(() => window.removeEventListener("keydown", onKeyDown));
    cleanupFns.push(() => viewport.removeEventListener("touchstart", onTouchStart));
    cleanupFns.push(() => viewport.removeEventListener("touchmove", onTouchMove));
    cleanupFns.push(() => viewport.removeEventListener("touchend", onTouchEnd));
    cleanupFns.push(() => viewport.removeEventListener("touchcancel", onTouchEnd));
  }

  // Low landscape phones: the segment bar (one segment per shot) jumps to that shot. The bar is hidden by CSS elsewhere.
  // Shot card: tap a shot in the timeline (or "Tap for details") to open its card; tap again to close.
  // The main ✕ closes the card first, then the plan. It stays open while you move between shots.
  function setInfoOpen(open) {
    modal.classList.toggle("is-info-open", open);
    modal.querySelectorAll(".spv3Info").forEach((el) => el.setAttribute("aria-hidden", open ? "false" : "true"));
    emit("sm:plan_shot_card", { open, title: currentPlan?.title || "", slide: activeSlide });
  }

  function onShotPick(el) {
    const slide = Number(el.getAttribute("data-spv3-shot"));
    if (!Number.isFinite(slide)) return;
    const hasNotes = el.classList.contains("has-notes");
    if (slide === activeSlide) {
      if (hasNotes) setInfoOpen(!modal.classList.contains("is-info-open"));
      return;
    }
    goTo(slide, true);
    if (hasNotes && !modal.classList.contains("is-info-open")) setInfoOpen(true);
  }

  modal.addEventListener("click", (e) => {
    if (!e.target.closest) return;
    if (e.target.closest("[data-spv3-info-close]")) { setInfoOpen(false); return; }
    const shot = e.target.closest("[data-spv3-shot]");
    if (shot) onShotPick(shot);
  });

  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const shot = e.target.closest && e.target.closest("[data-spv3-shot].has-notes");
    if (!shot) return;
    e.preventDefault();
    onShotPick(shot);
  });

  modal.addEventListener("click", (e) => {
    const seg = e.target.closest && e.target.closest("[data-spv3-seg]");
    if (!seg) return;
    goTo(Number(seg.getAttribute("data-spv3-seg")), true);
  });

  window.addEventListener("resize", setPlanViewportHeight);
  window.addEventListener("orientationchange", setPlanViewportHeight);
  setPlanViewportHeight();

  window.addEventListener("sm:open-plan", (e) => {
    const detail = e.detail || {};
    if (!detail.plan) return;
    openPlan(detail.plan, detail.allItems || []);
    e.preventDefault();   // tells library.js the plan is open, so it skips its direct fallback
  });

  // Prev/Next in the player moved to another shot of the plan: come back to that shot on close.
  window.addEventListener("sm:plan-player-step", (e) => {
    const i = Number(e.detail?.stepIndex);
    if (suspendedPlanState && Number.isFinite(i)) suspendedPlanState.activeSlide = i + 1;
  });

  window.addEventListener("sm:reopen-plan-after-player", () => {
    if (!suspendedPlanState?.plan) return;

    const saved = suspendedPlanState;
    suspendedPlanState = null;

    openPlan(saved.plan, saved.allItems || []);
    if ((saved.activeSlide || 0) > 0) {
      activeSlide = saved.activeSlide || 0;
      renderSlides();
    }
  });

  window.SMPlanViewerV3 = {
    open: openPlan,
    close: closeModal
  };
})();
