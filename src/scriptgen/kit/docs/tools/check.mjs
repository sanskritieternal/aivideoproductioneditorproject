// Production Bible project checker. Made by the AI Video Production Editor (scripts/build-kit-checker.mjs); do not edit by hand.
// Usage: node check.mjs <project folder>   (library.json must sit beside this file)
// src/scriptgen/kit/checkCli.ts
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// src/services/characterLocks.ts
var STATE_WORDS = {
  locked: "locked",
  lock: "locked",
  fixed: "locked",
  flexible: "flexible",
  flex: "flexible",
  loose: "flexible",
  scene: "scene",
  "scene-dependent": "scene",
  "scene dependent": "scene",
  "scene-specific": "scene",
  "per scene": "scene",
  na: "na",
  "n/a": "na",
  "not applicable": "na",
  "not-applicable": "na",
  none: "na"
};
var same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
var lockStateOf = (states, lock) => {
  if (!states) return "locked";
  const key = Object.keys(states).find((candidate) => same(candidate, lock));
  return key ? states[key] : "locked";
};
var locksToRepeat = (locks, states) => (locks || []).map((entry2) => entry2.trim()).filter((lock) => lock && ["locked", "scene"].includes(lockStateOf(states, lock)));
var parseLockStates = (text, locks) => {
  const states = {};
  const skipped = [];
  for (const raw of String(text || "").split(";")) {
    const entry2 = raw.trim();
    if (!entry2) continue;
    const equals = entry2.lastIndexOf("=");
    if (equals <= 0) {
      skipped.push(entry2);
      continue;
    }
    const lock = entry2.slice(0, equals).trim();
    const state = STATE_WORDS[entry2.slice(equals + 1).trim().toLowerCase()];
    const known = (locks || []).find((candidate) => same(candidate, lock));
    if (!lock || !state || !known) {
      skipped.push(entry2);
      continue;
    }
    if (state !== "locked") states[known.trim()] = state;
  }
  return { states: Object.keys(states).length ? states : void 0, skipped };
};

// src/data/promptPhrases.ts
var CAMERA_PROMPTS = {
  "auto": "",
  "arri-alexa35": "shot on ARRI Alexa 35, cinematic digital, high dynamic range",
  "red-vraptor": "shot on RED V-Raptor 8K, ultra-detailed, crisp",
  "sony-venice2": "shot on Sony Venice 2, rich cinematic color",
  "blackmagic-6k": "shot on Blackmagic 6K, filmic, Super 35",
  "film-35mm": "shot on 35mm film, subtle grain, halation",
  "film-16mm": "shot on 16mm film, visible grain, organic texture",
  "imax-70mm": "shot on IMAX 70mm, large format, ultra clean detail",
  "iphone-15": "shot on iPhone 15 Pro, handheld, modern mobile look"
};
var LENS_PROMPTS = {
  "auto": "",
  "14mm": "14mm ultra-wide lens, dramatic perspective",
  "20mm": "20mm wide lens, broad field of view, strong sense of depth",
  "24mm": "24mm wide lens, expansive field of view",
  "28mm": "28mm lens, wide natural perspective, documentary feel",
  "35mm": "35mm lens, natural perspective",
  "40mm": "40mm lens, natural perspective, gentle subject emphasis",
  "50mm": "50mm standard lens, balanced framing",
  "65mm": "65mm lens, slightly compressed perspective, flattering framing",
  "70mm": "70mm lens, mild compression, clean subject separation",
  "85mm": "85mm portrait lens, soft background separation",
  "macro-100": "100mm macro lens, extreme close focus, razor-thin depth of field, fine surface detail",
  "135mm": "135mm telephoto lens, compressed perspective",
  "200mm": "200mm telephoto lens, strongly compressed perspective, flattened background",
  "anamorphic-40": "40mm anamorphic lens, oval bokeh, cinematic flares",
  "tilt-shift-45": "45mm tilt-shift lens, selective focus",
  "probe-24": "24mm probe lens, macro close-up, deep focus",
  "vintage-58": "58mm vintage lens, swirly bokeh, dreamy highlights",
  "fisheye-8": "8mm fisheye lens, extreme barrel distortion, curved lines, very wide field of view"
};

// src/data/cameraData.ts
var camera = (id, label, sensor, pickerLabel) => ({ id, label, pickerLabel, prompt: CAMERA_PROMPTS[id], sensor });
var lens = (id, label, focalMm, type = "Spherical", extra = {}) => ({ id, label, prompt: LENS_PROMPTS[id], focalMm, type, squeeze: 1, ...extra });
var CAMERA_BODIES = [
  camera("auto", "Auto (No Camera Hint)", void 0, "Auto Camera"),
  camera("arri-alexa35", "ARRI Alexa 35", { widthMm: 27.99, heightMm: 19.22, format: "Super 35 (4:3 open gate)" }),
  camera("red-vraptor", "RED V-Raptor 8K", { widthMm: 40.96, heightMm: 21.6, format: "Vista Vision 8K" }),
  camera("sony-venice2", "Sony Venice 2", { widthMm: 36.2, heightMm: 24.1, format: "Full frame 8.6K" }),
  camera("blackmagic-6k", "Blackmagic 6K", { widthMm: 23.1, heightMm: 12.99, format: "Super 35" }),
  camera("film-35mm", "35mm Film", { widthMm: 24.89, heightMm: 18.66, format: "35mm full aperture" }),
  camera("film-16mm", "16mm Film", { widthMm: 10.26, heightMm: 7.49, format: "16mm" }),
  camera("imax-70mm", "IMAX 70mm", { widthMm: 69.6, heightMm: 48.5, format: "70mm 15-perf" }),
  camera("iphone-15", "iPhone 15 Pro", { widthMm: 9.8, heightMm: 7.3, format: "Phone main sensor (1/1.28 inch)" })
];
var LENS_SPECS = [
  lens("auto", "Auto (No Lens Hint)", void 0, "Spherical", { pickerLabel: "Auto Lens" }),
  lens("14mm", "14mm Ultra Wide", 14),
  lens("20mm", "20mm Wide", 20),
  lens("24mm", "24mm Wide", 24),
  lens("28mm", "28mm Wide", 28),
  lens("35mm", "35mm", 35),
  lens("40mm", "40mm", 40),
  lens("50mm", "50mm", 50),
  lens("65mm", "65mm", 65),
  lens("70mm", "70mm", 70),
  lens("85mm", "85mm Portrait", 85),
  lens("macro-100", "100mm Macro", 100, "Specialty"),
  lens("135mm", "135mm Telephoto", 135),
  lens("200mm", "200mm Telephoto", 200),
  lens("anamorphic-40", "40mm Anamorphic 2x", 40, "Anamorphic", {
    pickerLabel: "40mm Anamorphic",
    squeeze: 2,
    aspectOverride: { imageGeneration: "239:100", projectHub: "2.39:1", hint: "cinemascope 2.39:1, anamorphic de-squeezed, widescreen framing" }
  }),
  lens("tilt-shift-45", "45mm Tilt-Shift", 45, "Specialty"),
  lens("probe-24", "24mm Probe Macro", 24, "Specialty"),
  lens("vintage-58", "58mm Vintage", 58, "Specialty"),
  lens("fisheye-8", "8mm Fisheye", 8, "Specialty")
];

// src/data/compositionData.ts
var COMPOSITION_PRESETS = [
  { id: "rule_of_thirds", label: "Rule of Thirds", aliases: ["thirds", "third lines"], prompt: "composed on the rule of thirds, the subject placed on a third line", group: "balance" },
  { id: "centered", label: "Centered", aliases: ["center", "centre", "centred", "central"], prompt: "subject centered in the frame", group: "balance" },
  { id: "symmetrical", label: "Symmetrical", aliases: ["symmetry", "one-point symmetry"], prompt: "strictly symmetrical composition, mirrored left and right", group: "balance" },
  { id: "golden_ratio", label: "Golden Ratio", aliases: ["golden spiral", "fibonacci"], prompt: "composed on the golden ratio spiral", group: "balance" },
  { id: "leading_lines", label: "Leading Lines", aliases: ["lines lead", "converging lines"], prompt: "strong leading lines draw the eye to the subject", group: "depth" },
  { id: "layered_depth", label: "Foreground / Midground / Background", aliases: ["layers", "layered", "depth layers", "foreground interest"], prompt: "layered depth with a clear foreground, midground and background", group: "depth" },
  { id: "deep_focus", label: "Deep Focus", aliases: ["deep space", "everything sharp"], prompt: "deep focus, near and far both sharp", group: "depth" },
  { id: "frame_within_frame", label: "Frame Within a Frame", aliases: ["natural frame", "doorway frame", "window frame"], prompt: "the subject seen through a frame within the frame (a doorway, a window or an arch)", group: "framing" },
  { id: "over_shoulder_foreground", label: "Foreground Obstruction", aliases: ["foreground blur", "peeking", "obscured foreground"], prompt: "out-of-focus foreground element partly framing the subject", group: "framing" },
  { id: "negative_space", label: "Negative Space", aliases: ["empty space", "breathing room", "minimalist"], prompt: "generous negative space around a small subject", group: "space" },
  { id: "headroom_tight", label: "Tight Framing", aliases: ["tight", "cropped", "tight crop"], prompt: "tight framing that crops close around the subject", group: "space" },
  { id: "looking_room", label: "Looking Room", aliases: ["lead room", "nose room", "eyeline space"], prompt: "extra space in front of the subject in the direction they look", group: "space" },
  { id: "low_horizon", label: "Low Horizon", aliases: ["big sky", "sky heavy"], prompt: "low horizon line with a large sky", group: "space" },
  { id: "high_horizon", label: "High Horizon", aliases: ["ground heavy", "land heavy"], prompt: "high horizon line with a large foreground", group: "space" }
];

// src/data/weatherData.ts
var WEATHER_PRESETS = [
  { id: "clear", label: "Clear Sky", aliases: ["sunny", "fair", "blue sky"], prompt: "clear sky, dry air" },
  { id: "overcast", label: "Overcast", aliases: ["cloudy", "grey sky", "gray sky"], prompt: "overcast sky, flat soft daylight" },
  { id: "light_rain", label: "Light Rain", aliases: ["drizzle", "rain", "shower"], prompt: "light rain falling, wet surfaces catching reflections" },
  { id: "heavy_rain", label: "Heavy Rain", aliases: ["downpour", "pouring rain", "monsoon"], prompt: "heavy rain, dense streaks of water, soaked surfaces" },
  { id: "storm", label: "Storm", aliases: ["thunderstorm", "stormy", "lightning"], prompt: "storm weather, dark churning clouds, gusting wind" },
  { id: "fog", label: "Fog", aliases: ["foggy", "mist", "misty"], prompt: "thick fog softening the distance" },
  { id: "haze", label: "Haze", aliases: ["hazy", "dust haze", "smog"], prompt: "warm atmospheric haze, soft contrast in the distance" },
  { id: "snow", label: "Snowfall", aliases: ["snowing", "snowy", "falling snow"], prompt: "snow falling gently, cold muted air" },
  { id: "blizzard", label: "Blizzard", aliases: ["whiteout", "snowstorm"], prompt: "blizzard, driving snow and low visibility" },
  { id: "wind", label: "Windy", aliases: ["gale", "breezy", "gusts"], prompt: "strong wind moving hair, cloth and foliage" },
  { id: "dust", label: "Dust / Sandstorm", aliases: ["sandstorm", "dusty", "desert wind"], prompt: "dust and sand blowing through the air" },
  { id: "heat_shimmer", label: "Heat Shimmer", aliases: ["heat haze", "mirage", "scorching"], prompt: "heat shimmer rising from the ground, harsh dry light" },
  { id: "after_rain", label: "After the Rain", aliases: ["petrichor", "wet after rain", "puddles"], prompt: "just after rain, puddles and dripping leaves, clearing clouds" },
  { id: "smoke", label: "Smoke / Smoky Air", aliases: ["smoky", "smoke filled", "burning"], prompt: "smoke drifting through the air, light shafts catching it" }
];

// src/data/eyelineData.ts
var EYELINE_PRESETS = [
  { id: "direct", label: "Direct to Camera", aliases: ["to camera", "at camera", "looking at the lens", "breaking the fourth wall", "fourth wall"], prompt: "looking straight into the lens" },
  { id: "off_left", label: "Off Camera Left", aliases: ["looking left", "eyeline left", "frame left eyeline"], prompt: "eyeline directed off camera to the left" },
  { id: "off_right", label: "Off Camera Right", aliases: ["looking right", "eyeline right", "frame right eyeline"], prompt: "eyeline directed off camera to the right" },
  { id: "up", label: "Looking Up", aliases: ["upward gaze", "eyes up", "gazing up"], prompt: "eyes raised, looking up and out of frame" },
  { id: "down", label: "Looking Down", aliases: ["downcast", "eyes down", "lowered gaze"], prompt: "eyes lowered, looking down" },
  { id: "away", label: "Looking Away", aliases: ["avoiding eye contact", "turned away", "gazing away"], prompt: "looking away from the camera, avoiding the lens" },
  { id: "at_subject", label: "At Another Character", aliases: ["at other character", "at scene partner", "looking at the other", "exchange of looks"], prompt: "looking at another character just off camera" }
];
var SCREEN_SIDE_PRESETS = [
  { id: "left", label: "Frame Left", aliases: ["screen left", "left of frame", "on the left"], prompt: "subject on the left side of the frame" },
  { id: "center", label: "Frame Center", aliases: ["screen center", "centre", "middle", "center of frame"], prompt: "subject in the middle of the frame" },
  { id: "right", label: "Frame Right", aliases: ["screen right", "right of frame", "on the right"], prompt: "subject on the right side of the frame" }
];

// src/data/shotPresetIds.ts
var CAMERA_PRESET_OPTIONS = CAMERA_BODIES.map(({ id, label }) => ({ id, label }));
var LENS_PRESET_OPTIONS = LENS_SPECS.map(({ id, label }) => ({ id, label }));
var CAMERA_MOVEMENT_PRESETS = [
  { id: "none", label: "No Movement", prompt: "", group: "Still" },
  { id: "zoom-in", label: "Zoom In", prompt: "slow zoom in", group: "Push and pull" },
  { id: "zoom-out", label: "Zoom Out", prompt: "slow zoom out", group: "Push and pull" },
  { id: "dolly-in", label: "Dolly In", prompt: "slow dolly in", group: "Push and pull" },
  { id: "dolly-out", label: "Dolly Out", prompt: "slow dolly out", group: "Push and pull" },
  { id: "crash-zoom", label: "Crash Zoom", prompt: "crash zoom, very fast abrupt zoom in on the subject", group: "Push and pull" },
  { id: "snap-zoom", label: "Snap Zoom", prompt: "snap zoom, quick abrupt zoom toward the subject", group: "Push and pull" },
  { id: "whip-zoom", label: "Whip Zoom", prompt: "whip zoom, rapid energetic zoom change", group: "Push and pull" },
  { id: "pull-back-reveal", label: "Pull Back Reveal", prompt: "camera pulls back to reveal the surroundings outside the first frame", group: "Push and pull" },
  { id: "pan-left", label: "Pan Left", prompt: "smooth pan left", group: "Pan and tilt" },
  { id: "pan-right", label: "Pan Right", prompt: "smooth pan right", group: "Pan and tilt" },
  { id: "pan-up", label: "Pan Up", prompt: "smooth pan up", group: "Pan and tilt" },
  { id: "pan-down", label: "Pan Down", prompt: "smooth pan down", group: "Pan and tilt" },
  { id: "tilt-up", label: "Tilt Up", prompt: "gentle tilt up", group: "Pan and tilt" },
  { id: "tilt-down", label: "Tilt Down", prompt: "gentle tilt down", group: "Pan and tilt" },
  { id: "whip-pan", label: "Whip Pan", prompt: "whip pan, extremely fast pan with strong motion blur", group: "Pan and tilt" },
  { id: "pan-reveal", label: "Pan Reveal", prompt: "horizontal pan that uncovers the subject as the camera turns", group: "Pan and tilt", note: "Tested with VEO Studio: the camera turned only slightly, from a close-up and from a high wide frame." },
  { id: "tilt-reveal", label: "Tilt Reveal", prompt: "camera tilts vertically to reveal what lies above the starting frame", group: "Pan and tilt" },
  { id: "truck-left", label: "Truck Left", prompt: "camera truck left", group: "Side, arc and orbit" },
  { id: "truck-right", label: "Truck Right", prompt: "camera truck right", group: "Side, arc and orbit" },
  { id: "orbit", label: "Orbit", prompt: "slow orbital move around subject", group: "Side, arc and orbit" },
  { id: "arc-left", label: "Arc Left", prompt: "camera arcs left around the subject on a curved path", group: "Side, arc and orbit" },
  { id: "arc-right", label: "Arc Right", prompt: "camera arcs right around the subject on a curved path", group: "Side, arc and orbit" },
  { id: "orbit-reveal", label: "Orbit Reveal", prompt: "camera arcs around the subject, revealing hidden details and the scenery behind", group: "Side, arc and orbit" },
  { id: "orbit-clockwise", label: "Orbit Clockwise", prompt: "camera orbits clockwise around the subject in a smooth circular path, subject stays centered", group: "Side, arc and orbit", note: "Tested with VEO Studio: followed once, the camera circles the subject. Clockwise as seen from above (the direction on screen was not measured). The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries." },
  { id: "orbit-counter-clockwise", label: "Orbit Counter-Clockwise", prompt: "camera orbits counter-clockwise around the subject in a smooth circular path, subject stays centered", group: "Side, arc and orbit", note: "Tested with VEO Studio: followed once, the camera circles the subject the opposite way to Orbit Clockwise. Counter-clockwise as seen from above. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries." },
  { id: "orbit-quarter", label: "Orbit Quarter Circle", prompt: "camera orbits around the subject for about a quarter of a circle, ending at the subject's side", group: "Side, arc and orbit", note: "Not tested with a video model yet. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries." },
  { id: "orbit-half", label: "Orbit Half Circle", prompt: "camera orbits around the subject for about half a circle, ending on the opposite side", group: "Side, arc and orbit", note: "Not tested with a video model yet. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries." },
  { id: "spiral-up", label: "Spiral Up", prompt: "camera circles the subject while rising in a spiral, looking down more as it climbs", group: "Side, arc and orbit", note: "Tested with VEO Studio: followed once, the camera rises toward an overhead view, with some roll; it can end steeper than a gentle spiral. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries." },
  { id: "spiral-in", label: "Spiral In", prompt: "camera spirals inward, circling the subject and moving steadily closer", group: "Side, arc and orbit", note: "Not tested with a video model yet. The model does not control how far the camera turns: the extent is only a hint, the direction is what the prompt carries." },
  { id: "parallax", label: "Parallax", prompt: "parallax camera move, foreground and background shift at different speeds for depth", group: "Side, arc and orbit" },
  { id: "crane-up", label: "Crane Up", prompt: "crane up, camera rises smoothly, revealing more of the scene", group: "Vertical and aerial" },
  { id: "crane-down", label: "Crane Down", prompt: "crane down, camera descends smoothly toward the subject", group: "Vertical and aerial", note: "Tested with VEO Studio: from a close-up portrait there was no clear descent, from a high wide frame it came down to street level.", caveat: "needs a high or wide frame" },
  { id: "jib-up", label: "Jib Up", prompt: "jib up, camera sweeps upward in a gentle arc", group: "Vertical and aerial" },
  { id: "jib-down", label: "Jib Down", prompt: "jib down, camera sweeps downward in a gentle arc", group: "Vertical and aerial" },
  { id: "pedestal-up", label: "Pedestal Up", prompt: "pedestal up, camera rises straight up, viewing direction unchanged", group: "Vertical and aerial" },
  { id: "pedestal-down", label: "Pedestal Down", prompt: "pedestal down, camera lowers straight down, viewing direction unchanged", group: "Vertical and aerial" },
  { id: "aerial-rise", label: "Aerial Rise", prompt: "aerial rise, drone climbs to reveal a wider view of the location", group: "Vertical and aerial" },
  { id: "aerial-descent", label: "Aerial Descent", prompt: "aerial descent, drone descends toward the subject", group: "Vertical and aerial", note: "Tested with VEO Studio: from a close-up portrait the frame barely changed, from a high wide frame it came down to street level behind the subject.", caveat: "needs a high or wide frame" },
  { id: "drone-top-down", label: "Drone Top-Down Tracking", prompt: "drone tracks the subject from directly above, camera pointing straight down, top-down view", group: "Vertical and aerial", note: "Tested with VEO Studio: followed once from a close eye-level frame, the camera rose and tilted to a straight-down view of the street; the subject ended at the bottom edge of the frame, not centred under the camera." },
  { id: "drone-flyover", label: "Drone Flyover", prompt: "drone flies forward low over the landscape, ground passing below, camera looking ahead", group: "Vertical and aerial", note: "Not tested with a video model yet." },
  { id: "low-angle-rise", label: "Low-Angle Rise", prompt: "camera starts at a low angle and rises, emphasising the height of the subject", group: "Vertical and aerial" },
  { id: "handheld", label: "Handheld", prompt: "handheld camera, subtle micro jitters", group: "Handheld and shake" },
  { id: "camera-shake", label: "Camera Shake", prompt: "noticeable camera shake, impact vibration", group: "Handheld and shake" },
  { id: "fpv-drone", label: "FPV Drone", prompt: "fast FPV drone flight through the location, agile swooping movement", group: "Handheld and shake" },
  { id: "fpv-dive", label: "FPV Dive", prompt: "FPV drone dives steeply toward the subject, fast descent, then levels out", group: "Handheld and shake", note: "Tested with VEO Studio: only partly followed in two tries; one drew a drone into the frame with blur, the other rose to a top-down view instead of diving." },
  { id: "fpv-gap-pass", label: "FPV Gap Pass", prompt: "FPV drone flies fast through a narrow gap between two objects, then opens out on the far side", group: "Handheld and shake", note: "Not tested with a video model yet. The model may not keep the path clear of the objects." },
  { id: "fpv-close-pass", label: "FPV Close Pass", prompt: "FPV drone sweeps past the subject at close range, fast, then flies on", group: "Handheld and shake", note: "Not tested with a video model yet. The model may not keep the path clear of the subject." },
  { id: "shoulder-follow", label: "Shoulder Follow", prompt: "shoulder-mounted camera follows the subject, natural slight sway", group: "Handheld and shake", note: "Tested with VEO Studio: the frame stayed almost still in two tries (a close-up and a view from behind the subject)." },
  { id: "snorricam", label: "Snorricam", prompt: "snorricam, camera fixed to the actor and facing them, face steady while the background moves", group: "Handheld and shake" },
  { id: "side-tracking", label: "Side Tracking", prompt: "side tracking shot, camera travels parallel to the subject keeping a side view", group: "Tracking and follow" },
  { id: "backward-tracking", label: "Backward Tracking", prompt: "camera moves backward facing the subject, keeping pace as they walk toward it", group: "Tracking and follow" },
  { id: "forward-tracking", label: "Forward Tracking", prompt: "camera moves forward in the direction the subject is travelling", group: "Tracking and follow", note: "Tested with VEO Studio: the frame stayed the same from a close-up and drifted forward only slowly from behind the subject." },
  { id: "lead-shot", label: "Lead Shot", prompt: "camera travels in front of the moving subject, facing back toward them", group: "Tracking and follow" },
  { id: "follow-shot", label: "Follow Shot", prompt: "camera follows closely behind the moving subject", group: "Tracking and follow" },
  { id: "tracking-360", label: "360 Tracking", prompt: "360 tracking, camera circles the moving subject while keeping them framed", group: "Tracking and follow" },
  { id: "slow-motion", label: "Slow Motion", prompt: "slow motion, the action appears slowed down", group: "Speed and time", note: "Tested with VEO Studio: no measurable change of pace in two tries (a close-up and a wide frame)." },
  { id: "speed-ramp", label: "Speed Ramp", prompt: "speed ramp, playback shifts between normal speed and slow motion within the shot", group: "Speed and time", note: "Tested with VEO Studio: no measurable change of pace in two tries (a close-up and a wide frame)." },
  { id: "time-lapse", label: "Time-lapse", prompt: "time-lapse, rapid playback of change over a long period", group: "Speed and time" },
  { id: "hyperlapse", label: "Hyperlapse", prompt: "hyperlapse, camera glides forward through the scene in fast time-lapse", group: "Speed and time" },
  { id: "bullet-time", label: "Bullet Time", prompt: "bullet time, action nearly frozen while the camera moves around the subject", group: "Speed and time", note: "Tested with VEO Studio: the camera orbits, but nothing freezes." },
  { id: "pov-hands", label: "POV Hands in Frame", prompt: "first-person view, the viewer's own hands visible at the bottom of the frame", group: "POV and subjective", note: "Tested with VEO Studio: followed once, the viewer hands stay in the bottom of the frame; the camera itself hardly moves." },
  { id: "pov-walking", label: "POV Walking", prompt: "first-person view walking forward, natural head bob, hands not visible", group: "POV and subjective", note: "Tested with VEO Studio: not followed, the shot stayed third-person with a slow creep toward the subject and no steps." },
  { id: "pov-driving", label: "POV Driving", prompt: "first-person view from the driver seat, hands on the wheel, road ahead through the windshield", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-visor", label: "POV Through a Visor", prompt: "first-person view through a helmet visor, curved glass edges and faint reflections at the frame border", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-swimming", label: "POV Swimming", prompt: "first-person swimming view, water line rising and falling across the frame, arms entering the water", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-handlebars", label: "POV Over the Handlebars", prompt: "first-person view over the handlebars of a bike, hands on the grips, road ahead", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-peephole", label: "POV Peephole", prompt: "view through a door peephole, circular fisheye frame with dark edges, distorted wide view", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-binoculars", label: "POV Binoculars", prompt: "view through binoculars, two overlapping round frames with dark edges, magnified slightly shaky image", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-night-vision", label: "Night-Vision Look", prompt: "night-vision look, green-tinted grainy image, bright light sources bloom, dark shadows", group: "POV and subjective", note: "Tested with VEO Studio: followed once, green grainy look with bright blooms." },
  { id: "pov-thermal", label: "Thermal Look", prompt: "thermal imaging look, false-colour heat image, warm bodies bright against a cool background", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-bodycam", label: "Bodycam", prompt: "chest-mounted body camera view, wide lens, rough sway as the wearer moves, low-fidelity video look", group: "POV and subjective", note: "Not tested with a video model yet." },
  { id: "pov-dashcam", label: "Dashcam", prompt: "fixed dashboard camera view through the windshield, road ahead, wide lens, steady and slightly compressed", group: "POV and subjective", note: "Not tested with a video model yet." }
];
var SHOT_TYPE_PRESET_OPTIONS = [
  { id: "closeup", label: "Close Up" },
  { id: "extreme_closeup", label: "Macro / Extreme Close Up" },
  { id: "medium", label: "Medium Shot" },
  { id: "full_body", label: "Full Body" },
  { id: "ots", label: "Over The Shoulder" },
  { id: "wide", label: "Wide Shot" },
  { id: "extreme_wide", label: "Extreme Wide" },
  { id: "low_angle", label: "Low Angle" },
  { id: "overhead", label: "Overhead" },
  { id: "b_roll", label: "Detail / B-Roll" },
  { id: "cowboy", label: "Cowboy Shot" },
  { id: "pov", label: "Point of View" },
  { id: "dutch", label: "Dutch Angle" },
  { id: "high_angle", label: "High Angle" },
  { id: "worms_eye", label: "Worm's Eye View" },
  { id: "rack_focus", label: "Rack Focus" },
  { id: "dolly_zoom", label: "Dolly Zoom" },
  { id: "tracking", label: "Tracking Shot" },
  { id: "panning", label: "Panning Shot" },
  { id: "tilt", label: "Tilt Shot" },
  { id: "establishing", label: "Establishing Shot" },
  { id: "medium_closeup", label: "Medium Close-Up" },
  { id: "big_closeup", label: "Big Close-Up" },
  { id: "medium_long", label: "Medium Long Shot" },
  { id: "two_shot", label: "Two-Shot" },
  { id: "group", label: "Group Shot" },
  { id: "profile", label: "Profile Shot" },
  { id: "insert", label: "Insert Shot" },
  { id: "reaction", label: "Reaction Shot" },
  { id: "environmental_portrait", label: "Environmental Portrait" },
  { id: "frame_within_frame", label: "Frame Within Frame" },
  { id: "dirty_single", label: "Dirty Single" },
  { id: "knee_level", label: "Knee-Level Camera" },
  { id: "waist_level", label: "Waist-Level Camera" }
];
var LIGHTING_PRESET_OPTIONS = [
  { id: "golden", label: "Golden Hour" },
  { id: "studio", label: "Studio" },
  { id: "cinematic", label: "Cinematic Warm" },
  { id: "neon", label: "Neon / Cyberpunk" },
  { id: "dramatic", label: "Dramatic / Low Key" },
  { id: "fantasy", label: "Fantasy / Ethereal" },
  { id: "natural", label: "Natural / Window" },
  { id: "rembrandt", label: "Rembrandt" },
  { id: "split", label: "Split Lighting" },
  { id: "butterfly", label: "Butterfly" },
  { id: "rim", label: "Rim Lighting" },
  { id: "silhouette", label: "Silhouette" },
  { id: "practical", label: "Practical" },
  { id: "volumetric", label: "Volumetric" },
  { id: "biolum", label: "Bioluminescence" },
  { id: "candle", label: "Candlelight" },
  { id: "hard", label: "Hard Light" },
  { id: "blue_hour", label: "Blue Hour" },
  { id: "chiaroscuro", label: "Chiaroscuro" },
  { id: "soft_mist", label: "Soft Mist" },
  { id: "even_daylight", label: "Even Daylight" },
  { id: "overcast", label: "Overcast Light" },
  { id: "sunrise", label: "Sunrise / Dawn" },
  { id: "sunset", label: "Sunset / Dusk" },
  { id: "moonlight", label: "Moonlight" },
  { id: "tungsten", label: "Tungsten Light" },
  { id: "fluorescent", label: "Fluorescent Light" },
  { id: "spotlight", label: "Spotlight" },
  { id: "high_key", label: "High-Key Lighting" },
  { id: "firelight", label: "Firelight" },
  { id: "color_gel", label: "Colored Gel Lighting" },
  { id: "loop", label: "Loop Lighting" },
  { id: "top", label: "Top Lighting" },
  { id: "underlight", label: "Underlighting" },
  { id: "bounce", label: "Bounce Lighting" },
  { id: "diffused", label: "Diffused Light" },
  { id: "direct_flash", label: "Direct Flash" },
  { id: "strobe", label: "Strobe Lighting" },
  { id: "laser", label: "Laser Lighting" }
];

// src/scriptgen/checker/py.ts
var WORD = "\\p{L}\\p{N}_";
var BOUNDARY = `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`;
var NOT_BOUNDARY = `(?:(?<=[${WORD}])(?=[${WORD}])|(?<![${WORD}])(?![${WORD}]))`;
var pyRe = (source, flags = "") => {
  let rest = source;
  let extra = "";
  for (; ; ) {
    const lead = rest.match(/^\(\?([msi])\)/);
    if (!lead) break;
    extra += lead[1];
    rest = rest.slice(lead[0].length);
  }
  let out = "";
  let inClass = false;
  for (let i = 0; i < rest.length; i += 1) {
    const ch = rest[i];
    if (ch === "\\") {
      const next = rest[i + 1];
      i += 1;
      if (next === "b" && !inClass) out += BOUNDARY;
      else if (next === "B" && !inClass) out += NOT_BOUNDARY;
      else if (next === "w") out += inClass ? WORD : `[${WORD}]`;
      else if (next === "W") out += `[^${WORD}]`;
      else if (next === "d") out += "\\p{Nd}";
      else if (next === "Z") out += "(?![\\s\\S])";
      else out += `\\${next}`;
      continue;
    }
    if (ch === "[" && !inClass) inClass = true;
    else if (ch === "]" && inClass) inClass = false;
    out += ch;
  }
  const all = new Set((flags + extra + "u").split(""));
  return new RegExp(out, [...all].join(""));
};
var ESCAPE = new RegExp("[.*+?^${}()|\\[\\]\\\\/]", "g");
var reEscape = (text) => text.replace(ESCAPE, "\\$&");
var LINE_BREAKS = new RegExp("\r\n|[\n\r\v\f-\x85\u2028\u2029]");
var splitLines = (text) => {
  const parts = text.split(LINE_BREAKS);
  if (parts.length && parts[parts.length - 1] === "") parts.pop();
  return parts;
};
var words = (text) => text.split(/\s+/).filter(Boolean);
var pyFloat = (text) => {
  const t = text.trim();
  return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t) ? Number(t) : null;
};
var fmtG = (n) => {
  if (Number.isInteger(n) && Math.abs(n) < 1e6) return String(n);
  return String(Number(n.toPrecision(6)));
};
var fmtFixed0 = (x) => {
  const floor = Math.floor(x);
  const diff = x - floor;
  let rounded;
  if (diff === 0.5) rounded = floor % 2 === 0 ? floor : floor + 1;
  else rounded = Math.round(x);
  return String(Object.is(rounded, -0) ? 0 : rounded);
};
var pyDictRepr = (map) => `{${[...map.entries()].map(([k, v]) => `${k}: ${v}`).join(", ")}}`;
var counter = (items = []) => {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) map.set(item, (map.get(item) || 0) + 1);
  return map;
};
var sortedStrings = (items) => [...items].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
var utf8Length = (text) => new TextEncoder().encode(text).length;
var plen = (text) => Array.from(text).length;

// src/scriptgen/checker/text.ts
var get = (d, key, fallback = "") => d.get(key) ?? fallback;
var toDict = (pairs) => {
  const d = /* @__PURE__ */ new Map();
  for (const [k, v] of pairs) d.set(k, v);
  return d;
};
var DURATION = pyRe("\\|\\s*(\\d+(?:\\.\\d+)?)\\s*s\\s*\\|");
var URL_RE = pyRe("https?://[^\\s|)>\\]]+");
var CODE = pyRe("\\b(?:CH|DV|ENV|PROP)-[A-Z0-9][A-Z0-9-]*\\b", "g");
var SLUG = pyRe("^(INT\\./EXT\\.|EXT\\./INT\\.|INT\\.|EXT\\.|I/E\\.) \\S");
var HEAD = pyRe("^### Shot (S\\d+-\\d+) \u2014 Scene (\\d+)\\s*$");
var KV_LINE = pyRe("^([A-Za-z][A-Za-z0-9 ./()\u2014-]*?):\\s?(.*)$");
var SEG = pyRe('([A-Z][^:"]{0,70}): "([^"]*)"', "g");
var codesIn = (text) => text.match(CODE) ?? [];
var kvBlocks = (text) => {
  const out = [];
  let last = null;
  for (const line of splitLines(text)) {
    if (!line.trim() || line.startsWith("```")) continue;
    if (line.startsWith("# ")) {
      last = null;
      continue;
    }
    if (/^https?:\/\//.test(line)) {
      out.push(["_source", line.trim()]);
      last = null;
      continue;
    }
    if (line[0] === " " || line[0] === "	") {
      if (last !== null) out[last] = [out[last][0], `${out[last][1]}
${line.trim()}`.trim()];
      continue;
    }
    const m = KV_LINE.exec(line);
    if (m) {
      const v = m[2].trim();
      out.push([m[1].trim(), v === "|" ? "" : v]);
      last = out.length - 1;
    } else last = null;
  }
  return out;
};
var kvDict = (text) => toDict(kvBlocks(text));
var fieldsOf = (buf) => {
  const pairs = kvBlocks(buf.join("\n"));
  return { fields: toDict(pairs.filter(([k]) => k !== "_source")), sources: pairs.filter(([k]) => k === "_source").map(([, v]) => v) };
};
var parseShots = (text) => {
  const shots = [];
  let cur = null;
  let buf = [];
  const close = () => {
    if (cur) {
      const { fields, sources } = fieldsOf(buf);
      cur.fields = fields;
      cur.sources = sources;
      cur.noFactualClaim = buf.some((l) => /^no factual claim\b/i.test(l.trim()));
    }
  };
  for (const line of splitLines(text)) {
    const m = HEAD.exec(line.trim());
    if (m) {
      close();
      cur = { label: m[1], scene: parseInt(m[2], 10), fields: /* @__PURE__ */ new Map(), sources: [] };
      shots.push(cur);
      buf = [];
    } else if (cur) buf.push(line);
  }
  close();
  return shots;
};
var section = (text, title) => {
  const m = pyRe(`(?m)^## ${reEscape(title)}[^\\n]*\\n(.*?)(?=^## |^# |\\Z)`, "s").exec(text);
  return m ? m[1] : null;
};
var tableRows = (block) => {
  const rows = [];
  for (const line of splitLines(block || "")) {
    const t = line.trim();
    if (t.startsWith("|") && !/^\s*\|[\s:|-]+\|\s*$/.test(line)) {
      rows.push(t.replace(/^\|+|\|+$/g, "").split("|").map((cell) => cell.trim()));
    }
  }
  return rows.slice(1);
};
var PLACEHOLDERS = /* @__PURE__ */ new Set([
  "none",
  "n/a",
  "na",
  "not applicable",
  "no narration",
  "no dialogue",
  "no speech",
  "nil",
  "null",
  "0 seconds",
  "tbd",
  "todo",
  "-",
  "\u2014",
  "not yet timelined",
  "unset"
]);
var isPlaceholder = (v) => PLACEHOLDERS.has(v.trim().replace(/^"+|"+$/g, "").trim().toLowerCase());
var speakerSegments = (vo) => {
  const segs = [...vo.matchAll(SEG)].map((m) => [m[1], m[2]]);
  if (!segs.length || vo.replace(SEG, "").trim()) return [];
  return segs;
};
var shotSeconds = (s, sps) => {
  const first = splitLines((get(s.fields, "description") || "").trim()).slice(0, 1);
  const m = first.length ? DURATION.exec(first[0]) : null;
  return m ? Number(m[1]) : sps;
};

// src/scriptgen/checker/appQa.ts
var CARD = pyRe('CARD:\\s*(title|chapter|end)\\b(?:\\s*\\|\\s*"([^"]+)")?');
var VOICE_WORDS = ["man", "woman", "boy", "girl"];
var CARD_WORDS = pyRe("\\b(banner|chapter|studio|title card|end card)\\b", "gi");
var UNSEEN_WORDS = pyRe("\\b(figures?|silhouettes?|footprints?|presence|apparitions?|shadowy|[\\w-]*shadow[- ](?:figures?|forms?|shapes?|presence|man|creature)|(?:figures?|forms?|shapes?|presence)\\s+(?:of|in)\\s+(?:the\\s+)?shadows?)\\b", "i");
var UNSEEN_SKIP = pyRe("\\b(?:zodiac|constellation|archer|stick|line|gold-line)\\s+figures?\\b", "gi");
var UNSEEN_LIMIT = pyRe("(?<![A-Za-z])no\\s|\\bmust not\\b", "i");
var HAND_ACT = pyRe("\\b(turns?|turning)\\s+(?:of\\s+)?(?:a|the|each)\\s+page\\b|\\bpag(?:e|es)\\s+turn\\w*|\\bturn\\s+of\\s+(?:a|the)\\s+page\\b|\\bpour(?:s|ing)?\\b|\\bpicks?\\s+up\\b|\\bpicking\\s+up\\b|\\b(?:holds?|holding|held)\\s+(?:an?|the|his|her|their|up)\\s+(?!frame\\b|shot\\b|camera\\b|still\\b|steady\\b)", "i");
var PERSON_WORDS = pyRe("\\b(man|woman|boy|girl|person|people|his|her|their|hands? of|priest|monk|elder|child|seeker|narrator|presenter|worker|farmer|doctor|physician|teacher|student)\\b", "i");
var AGE_VAGUE = pyRe("\\b(ambiguous|indeterminate|unspecified|unclear|undefined|vague|timeless)\\s+(?:middle\\s+)?age\\b|\\bage\\s+(?:is\\s+)?(?:ambiguous|indeterminate|unspecified|unclear)\\b|\\bmiddle[- ]aged?\\b|\\bambiguous\\b", "i");
var AGE_NUM = pyRe("\\b(\\d{1,3})[- ]years?[- ]old\\b|\\baged?\\s+(\\d{1,3})\\b|\\bage\\s*[:=]?\\s*(\\d{1,3})\\b", "gi");
var shotCard = (s) => {
  const f = s.fields;
  const m = CARD.exec(get(f, "description"));
  if (m) return [m[1], m[2] || ""];
  const pr = get(f, "prompt");
  const lead = pyRe("^\\s*(title card|chapter banner|chapter card|end card)\\b", "i").exec(pr);
  if (lead) {
    const lower = lead[1].toLowerCase();
    const kind = lower === "title card" ? "title" : lower === "end card" ? "end" : "chapter";
    const q = /"([^"]+)"/.exec(pr);
    return [kind, q && kind !== "end" ? q[1] : ""];
  }
  return null;
};
var checkAppQa = (brief, chars, shots, speakersByScene, W) => {
  const speakerIds = new Set([...speakersByScene.values()].flat());
  const covered = get(brief, "narratorVoice").trim() ? speakerIds : /* @__PURE__ */ new Set();
  for (const [cid, ch] of chars) {
    const vn = get(ch, "voiceNotes");
    const silent = pyRe("^\\s*(non-speaking|does not speak|silent|wordless|no speech|no voice)", "i").test(vn);
    const speaks = speakerIds.has(cid) || cid.endsWith("NARRATOR") || Boolean(vn) && !silent && Boolean(get(ch, "speechStyle"));
    if (!speaks || covered.has(cid)) continue;
    if (!VOICE_WORDS.some((w) => pyRe(`\\b${w}\\b`, "i").test(vn))) {
      W.push(`3_Production_Bible.md \xA77: ${cid} speaks but voiceNotes has none of the words Man, Woman, Boy, Girl; add one (e.g. 'Man, calm mid register') so the video model keeps the same voice`);
    }
  }
  for (const [cid, ch] of chars) {
    const ba = pyRe("\\d+").exec(get(ch, "baseAge"));
    if (!ba) continue;
    const base = parseInt(ba[0], 10);
    const text = ["description", "prompt", "consistencyNotes", "consistencyLocks", "designNotes"].map((k) => get(ch, k)).join(" ");
    const nums = /* @__PURE__ */ new Set();
    for (const m of text.matchAll(AGE_NUM)) nums.add(parseInt(m[1] || m[2] || m[3], 10));
    const other = [...nums].filter((n) => n !== base).sort((a, b) => a - b);
    const vague = AGE_VAGUE.exec(text);
    if (other.length) W.push(`3_Production_Bible.md \xA77: ${cid} baseAge is ${base} but the text says age ${other.join(", ")}; use one age everywhere`);
    else if (vague) W.push(`3_Production_Bible.md \xA77: ${cid} baseAge is ${base} but the text says '${vague[0]}'; write 'about ${base} years old' in the prompt so the image model matches baseAge`);
  }
  const noSound = [];
  const lockMisses = /* @__PURE__ */ new Map();
  for (const s of shots) {
    const f = s.fields;
    const lab = s.label;
    const pr = get(f, "prompt");
    const mp = get(f, "motionPrompt");
    const mv = get(f, "cameraMovementPreset");
    if (!mv) W.push(`${lab}: cameraMovementPreset is blank; write 'none' explicitly (blank is ambiguous in the app)`);
    for (const cid of sortedStrings(new Set(codesIn(get(f, "characters"))))) {
      const lockList = get(chars.get(cid) ?? /* @__PURE__ */ new Map(), "consistencyLocks").split(/[;,\n]/).map((x) => x.trim()).filter(Boolean);
      const locks = locksToRepeat(lockList, parseLockStates(get(chars.get(cid) ?? /* @__PURE__ */ new Map(), "lockStates"), lockList).states);
      if (!locks.length) continue;
      const low = pr.toLowerCase();
      const repeated = (lock) => {
        const sig = (lock.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length >= 4);
        return low.includes(lock.toLowerCase()) || sig.length > 0 && sig.every((w) => low.includes(w));
      };
      if (!locks.some(repeated)) {
        if (!lockMisses.has(cid)) lockMisses.set(cid, { locks, shots: [] });
        lockMisses.get(cid).shots.push(lab);
      }
    }
    const card = shotCard(s);
    if (card) {
      const [kind, text] = card;
      if (mv !== "none" || !pyRe("\\blocked\\b", "i").test(mp)) {
        W.push(`${lab}: ${kind} card must hold still; set cameraMovementPreset to 'none' (now '${mv}') and write 'locked' in motionPrompt`);
      }
      if (kind !== "end") {
        const drawn = pyRe("drawn:\\s*(video|app)", "i").exec(get(f, "description"));
        if (!drawn) {
          W.push(`${lab}: the ${kind} card says nothing about who draws its words; add 'drawn: video' (the picture has them, keep them in the prompt) or 'drawn: app' (the app draws them, keep them out of the prompt) to the CARD line`);
        }
        const rest = text ? pr.split(`"${text}"`).join(" ") : pr;
        const extra = sortedStrings(new Set([...rest.matchAll(CARD_WORDS)].map((m) => m[1].toLowerCase())));
        if (drawn && drawn[1].toLowerCase() === "app") {
          if (extra.length) {
            W.push(`${lab}: prompt has the words ${extra.map((x) => `'${x}'`).join(", ")}; the app draws this card, so ask for a plain scene only, and leave out any word that talks about a banner, a chapter or a title`);
          }
        } else if (extra.length && !pyRe("\\bonly (?:visible |printed |written )?(?:text|words|lettering)\\b", "i").test(pr)) {
          W.push(`${lab}: prompt has the words ${extra.map((x) => `'${x}'`).join(", ")} outside the card text; the model may print them. Say only that the exact words in quotes are the only text`);
        }
      }
    }
    const um = UNSEEN_WORDS.exec(pr.replace(UNSEEN_SKIP, " "));
    if (um && !UNSEEN_LIMIT.test(`${pr} ${get(f, "visualTriggers")}`)) {
      W.push(`${lab}: prompt says '${um[0]}' with no limit phrase; add what it must not look like (e.g. 'no coat, no boots, no face visible' or 'must not be a person')`);
    }
    const action = pyRe("(?m)^\\s*ACTION:\\s*(.*)$").exec(get(f, "description"));
    const text8 = `${pr} ${action ? action[1] : ""}`;
    const hm = HAND_ACT.exec(text8);
    if (hm && !get(f, "characters") && !PERSON_WORDS.test(text8) && !pyRe("no hands? visible", "i").test(`${text8} ${mp}`)) {
      W.push(`${lab}: hand action '${hm[0].trim()}' with no person named; name whose hand it is, or write 'no hands visible'`);
    }
    if (get(f, "voiceoverText")) {
      const snd = (name) => {
        for (const [k, v] of f) if (k.replaceAll("\u2014", "-").replaceAll("\u2013", "-").replaceAll("  ", " ").toLowerCase() === name) return v.trim();
        return "";
      };
      if (!snd("sound - music cue") && !snd("sound - sfx / ambience")) noSound.push(lab);
    }
  }
  for (const cid of sortedStrings(lockMisses.keys())) {
    const miss = lockMisses.get(cid);
    const shown = miss.shots.slice(0, 6).join(", ") + (miss.shots.length > 6 ? `, ... (${miss.shots.length} in all)` : "");
    W.push(`${miss.shots.length} shot ${"prompt"}(s) name ${cid} but repeat none of its consistencyLocks (${miss.locks.slice(0, 3).join("; ")}): ${shown}. Repeat them so the character looks the same in every shot (QA-18)`);
  }
  if (noSound.length) {
    W.push(`${noSound.length} narrated shots have both 'Sound - Music cue' and 'Sound - SFX / ambience' blank (${noSound.slice(0, 6).join(", ")}${noSound.length > 6 ? ", ..." : ""}); the app now reads both fields, so give each narrated shot a cue`);
  }
};

// src/data/shotTypeAxes.ts
var row = (part) => ({ size: null, verticalAngle: null, horizontalAngle: null, framingDevice: null, movement: null, focus: null, roll: null, ...part });
var SHOT_TYPE_AXES = {
  closeup: row({ size: "close" }),
  extreme_closeup: row({ size: "extreme_close" }),
  medium: row({ size: "medium" }),
  full_body: row({ size: "full" }),
  ots: row({ size: "medium", horizontalAngle: "behind", framingDevice: "over_shoulder" }),
  wide: row({ size: "wide" }),
  extreme_wide: row({ size: "extreme_wide" }),
  low_angle: row({ verticalAngle: "low" }),
  overhead: row({ size: "wide", verticalAngle: "overhead" }),
  b_roll: row({ size: "insert" }),
  cowboy: row({ size: "medium_long" }),
  pov: row({ framingDevice: "pov" }),
  dutch: row({ roll: "dutch" }),
  high_angle: row({ verticalAngle: "high" }),
  worms_eye: row({ verticalAngle: "worms_eye" }),
  rack_focus: row({ focus: "rack" }),
  dolly_zoom: row({ movement: "dolly_zoom" }),
  tracking: row({ movement: "tracking" }),
  panning: row({ movement: "pan" }),
  tilt: row({ movement: "tilt" }),
  establishing: row({ size: "extreme_wide" }),
  medium_closeup: row({ size: "medium_close" }),
  big_closeup: row({ size: "big_close" }),
  medium_long: row({ size: "medium_long" }),
  two_shot: row({ size: "medium", framingDevice: "two_shot" }),
  group: row({ size: "medium", framingDevice: "group" }),
  profile: row({ horizontalAngle: "profile" }),
  insert: row({ size: "insert" }),
  reaction: row({ size: "close" }),
  environmental_portrait: row({ size: "medium", framingDevice: "environmental" }),
  frame_within_frame: row({ framingDevice: "frame_within_frame" }),
  dirty_single: row({ size: "medium_close", framingDevice: "dirty_single" }),
  knee_level: row({ verticalAngle: "knee" }),
  waist_level: row({ verticalAngle: "waist" })
};
var shotTypeAxes = (id) => SHOT_TYPE_AXES[String(id || "")];
var COARSE_BY_SIZE = {
  extreme_wide: "wide",
  wide: "wide",
  full: "wide",
  medium_long: "medium",
  medium: "medium",
  medium_close: "close",
  close: "close",
  big_close: "close",
  extreme_close: "insert",
  insert: "insert"
};
var coverageSizeOfId = (id) => {
  const axes = shotTypeAxes(id);
  if (!axes) return "other";
  if (axes.framingDevice === "over_shoulder") return "ots";
  return axes.size ? COARSE_BY_SIZE[axes.size] : "other";
};
var isCloseSize = (id) => {
  const size = shotTypeAxes(id)?.size;
  return size === "medium_close" || size === "close" || size === "big_close" || size === "extreme_close" || size === "insert";
};

// src/services/cameraLint.ts
var RULE_OF_WARNING_CODE = {
  "opposite-direction": "no-opposite-move",
  "screen-side-flip": "axis-180",
  "same-eyeline-direction": "eyeline",
  "jump-cut": "jump-cut"
};
var OPPOSITES = [
  ["pan-left", "pan-right"],
  ["truck-left", "truck-right"],
  ["arc-left", "arc-right"],
  ["pan-up", "pan-down"],
  ["tilt-up", "tilt-down"],
  ["jib-up", "jib-down"],
  ["pedestal-up", "pedestal-down"],
  ["crane-up", "crane-down"],
  ["orbit-clockwise", "orbit-counter-clockwise"]
];
var isOpposite = (a, b) => OPPOSITES.some(([x, y]) => a === x && b === y || a === y && b === x);
var CLOSE_SIZE_WORDS = /\b(?:extreme close[- ]?up|big close[- ]?up|close[- ]?up|macro shot|tight shot)\b/i;
var WIDE_SIZE_WORDS = /\b(?:extreme wide shot|extreme long shot|wide shot|wide[- ]angle shot|long shot|establishing shot|full[- ]body shot|full shot)\b/i;
var sizeVsPromptNote = (shot, label) => {
  const size = coverageSizeOfId(shot.shotTypePresetId);
  const prompt = shot.prompt || "";
  if (!prompt) return null;
  const asksClose = CLOSE_SIZE_WORDS.test(prompt);
  const asksWide = WIDE_SIZE_WORDS.test(prompt);
  if (asksClose === asksWide) return null;
  const type = (shot.shotTypePresetId || "").replace(/_/g, " ");
  if (size === "wide" && asksClose) return `${label}: the shot type is ${type} (a wide frame) but the prompt asks for a close shot. The picture will follow the prompt; change one of the two.`;
  if ((size === "close" || size === "insert") && asksWide) return `${label}: the shot type is ${type} (a close frame) but the prompt asks for a wide shot. The picture will follow the prompt; change one of the two.`;
  return null;
};
var presetOf = (id) => CAMERA_MOVEMENT_PRESETS.find((preset) => preset.id === id);
var labelOf = (shot, index) => {
  if (shot.sceneNumber != null && shot.sceneShotNumber != null) return `Shot ${shot.sceneNumber}.${shot.sceneShotNumber}`;
  if (shot.shotNumber != null) return `Shot ${shot.shotNumber}`;
  return shot.id != null ? `Shot ${shot.id}` : `Shot at position ${index + 1}`;
};
var cameraDirectionWarnings = (shots) => {
  const warnings = [];
  const scenes = /* @__PURE__ */ new Map();
  shots.forEach((shot, index) => {
    const key = String(shot.sceneNumber ?? "");
    const list = scenes.get(key) ?? [];
    list.push({ shot, index });
    scenes.set(key, list);
  });
  for (const list of scenes.values()) {
    const ordered = [...list].sort((a, b) => (a.shot.sceneShotNumber ?? a.shot.shotNumber ?? a.index) - (b.shot.sceneShotNumber ?? b.shot.shotNumber ?? b.index) || a.index - b.index);
    ordered.forEach(({ shot, index }, position) => {
      const previous = ordered[position - 1];
      if (previous) {
        const sharedSubject = (shot.characters ?? []).some((name) => (previous.shot.characters ?? []).includes(name));
        if (sharedSubject && shot.shotTypePresetId && shot.shotTypePresetId === previous.shot.shotTypePresetId && (shot.cameraAngle ?? "") === (previous.shot.cameraAngle ?? "") && (shot.screenSideId ?? "") === (previous.shot.screenSideId ?? "") && shot.cameraMovementPreset === previous.shot.cameraMovementPreset) {
          warnings.push({ code: "jump-cut", shot: labelOf(shot, index), text: `${labelOf(shot, index)}: the same character in the same size, angle and position as ${labelOf(previous.shot, previous.index)}. Cut together it reads as a jump cut; change the size or the angle, or keep it only if the jump is the point.` });
        }
        const sides = [previous.shot.screenSideId, shot.screenSideId];
        if (sharedSubject && sides.every((side) => side === "left" || side === "right") && sides[0] !== sides[1]) {
          warnings.push({ code: "screen-side-flip", shot: labelOf(shot, index), text: `${labelOf(shot, index)}: the same character is on the ${sides[0]} of the frame in ${labelOf(previous.shot, previous.index)} and on the ${sides[1]} here. Without a reason (the camera crossed the line, the character moved) this reads as a jump across the 180-degree line.` });
        }
        const looks = [previous.shot.eyelinePresetId, shot.eyelinePresetId];
        const differentPeople = (previous.shot.characters ?? []).length > 0 && (shot.characters ?? []).length > 0 && !(shot.characters ?? []).some((name) => (previous.shot.characters ?? []).includes(name));
        if (differentPeople && looks.every((look) => look === "off_left" || look === "off_right") && looks[0] === looks[1]) {
          warnings.push({ code: "same-eyeline-direction", shot: labelOf(shot, index), text: `${labelOf(shot, index)}: two different people in a row both look ${looks[0] === "off_left" ? "to the left" : "to the right"}. In a conversation they look toward each other, so one eyeline should face the other way.` });
        }
      }
      const sizeNote = sizeVsPromptNote(shot, labelOf(shot, index));
      if (sizeNote) warnings.push({ code: "size-mismatch", shot: labelOf(shot, index), text: sizeNote });
      const movement = presetOf(shot.cameraMovementPreset);
      if (!movement || movement.id === "none") return;
      const label = labelOf(shot, index);
      if (movement.caveat && /wide|high/i.test(movement.caveat) && isCloseSize(shot.shotTypePresetId)) {
        warnings.push({ code: "needs-wide-frame", shot: label, text: `${label}: ${movement.label} ${movement.caveat}, but this is a close shot (${(shot.shotTypePresetId || "").replace(/_/g, " ")}); in tests the camera barely moved from a close frame.` });
      }
      const before = ordered[position - 1];
      const beforeMovement = before ? presetOf(before.shot.cameraMovementPreset) : void 0;
      if (before && beforeMovement && isOpposite(beforeMovement.id, movement.id)) {
        warnings.push({ code: "opposite-direction", shot: label, text: `${label}: ${movement.label} follows ${beforeMovement.label} in ${labelOf(before.shot, before.index)}; the opposite direction on the next shot can look like the camera switched sides. Keep one direction, or make the change deliberate.` });
      }
    });
  }
  return warnings.map((warning) => RULE_OF_WARNING_CODE[warning.code] ? { ...warning, ruleId: RULE_OF_WARNING_CODE[warning.code] } : warning);
};
var SAME_SHOT_REVERSALS = [...OPPOSITES, ["dolly-in", "dolly-out"], ["zoom-in", "zoom-out"]];

// src/scriptgen/checker/cameraGrammar.ts
var listOf = (value) => value.split(",").map((part) => part.trim()).filter(Boolean);
var checkCameraGrammar = (shots, W) => {
  const lint = shots.map((s) => ({
    id: s.label,
    sceneNumber: s.scene,
    cameraMovementPreset: get(s.fields, "cameraMovementPreset") || void 0,
    shotTypePresetId: get(s.fields, "shotTypePresetId") || void 0,
    screenSideId: get(s.fields, "screenSideId") || void 0,
    eyelinePresetId: get(s.fields, "eyelinePresetId") || void 0,
    cameraAngle: get(s.fields, "cameraAngle") || void 0,
    characters: listOf(get(s.fields, "characters"))
  }));
  for (const warning of cameraDirectionWarnings(lint)) W.push(warning.text);
};

// src/scriptgen/checker/structure.ts
var checkStructure = (brief, bible, shots, E, W, ctx) => {
  const name = get(brief, "structure").trim();
  if (!name) return;
  const found = ctx.structures.find((structure) => structure.id.toLowerCase() === name.toLowerCase());
  if (!found) {
    const have = ctx.structures.length ? sortedStrings(ctx.structures.map((structure) => structure.id).filter((id) => id !== "README")).join(", ") : "none";
    E.push(`1_Brief.md: structure '${name}' is not a file in Structures/ (available: ${have})`);
    return;
  }
  const beats = found.beats.map((b) => ({ name: b.name, lo: b.shareMin, hi: b.shareMax, plus: b.chapters === "1+", card: b.card }));
  if (!beats.length) {
    E.push(`Structures/${name}.md has no beats table the checker can read`);
    return;
  }
  const chapters = [];
  for (const r of tableRows(section(bible, "13. Chapters"))) {
    const m = pyRe("(\\d+)\\s*[\u2013-]\\s*(\\d+)").exec(r.length > 1 ? r[1] : "");
    if (m) chapters.push([r[0], Number(m[1]), Number(m[2])]);
  }
  const spsRaw = pyFloat(get(brief, "secondsPerShot") || "0");
  const lengthRaw = pyFloat(get(brief, "lengthSeconds") || "0");
  if (spsRaw === null || lengthRaw === null) return;
  const sps = spsRaw;
  const length = lengthRaw;
  const short = length > 0 && length < ctx.frameMinSeconds;
  const nb = beats.length;
  const nc = chapters.length;
  const plus = beats.flatMap((b, i) => b.plus ? [i] : []);
  if (short) return;
  if (nc < nb || nc > nb && plus.length !== 1) {
    E.push(`3_Production_Bible.md \xA713: structure '${name}' has ${nb} beats, so it needs ${plus.length === 1 ? "at least " : ""}${nb} chapters; found ${nc}`);
    return;
  }
  const extra = nc - nb;
  const owner = [];
  beats.forEach((b, i) => {
    const count = 1 + (plus.length && i === plus[0] ? extra : 0);
    for (let k = 0; k < count; k += 1) owner.push(i);
  });
  const cards = /* @__PURE__ */ new Map();
  shots.forEach((s, idx) => {
    const m = CARD.exec(get(s.fields, "description"));
    if (m) cards.set(idx, [m[1], m[2] || ""]);
  });
  const firstOfScene = /* @__PURE__ */ new Map();
  shots.forEach((s, idx) => {
    if (!firstOfScene.has(s.scene)) firstOfScene.set(s.scene, idx);
  });
  const expected = /* @__PURE__ */ new Map();
  chapters.forEach(([cname, a], i) => {
    const bi = owner[i];
    if (bi === void 0) return;
    const kind = { title: "title", banner: "chapter" }[beats[bi].card];
    if (kind && firstOfScene.has(a)) expected.set(firstOfScene.get(a), [kind, cname]);
  });
  if (beats[beats.length - 1].card === "end" && shots.length) expected.set(shots.length - 1, ["end", "the last shot"]);
  const byIndex = (map) => [...map.entries()].sort((x, y) => x[0] - y[0]);
  for (const [idx, [kind, where]] of byIndex(expected)) {
    const got = cards.get(idx);
    const s = shots[idx];
    if (!got || got[0] !== kind) {
      const what = { title: "the title card", chapter: "a chapter banner", end: "the end card" }[kind];
      E.push(`5_Shots.md ${s.label}: ${what} is expected here (${where}); add a 'CARD: ${kind}' line to its description`);
    }
  }
  for (const [idx, [kind, text]] of byIndex(cards)) {
    const s = shots[idx];
    const fl = s.fields;
    const lab = `5_Shots.md ${s.label}`;
    if (!expected.has(idx)) E.push(`${lab}: a '${kind}' card is not expected at this place in structure '${name}'`);
    if (idx === 0) E.push(`${lab}: the film must open on the hook, not on a card`);
    const narrOn = get(brief, "cardNarration").trim().toLowerCase().startsWith("on");
    const spoken = get(fl, "voiceoverText").trim();
    if (kind === "end") {
      if (spoken) E.push(`${lab}: the end card is silent; leave voiceoverText empty`);
    } else if (!narrOn) {
      if (spoken) E.push(`${lab}: a card has no narration; leave voiceoverText empty (or set cardNarration: on in the brief)`);
    } else if (!spoken) {
      E.push(`${lab}: cardNarration is on, so this ${kind} card needs a spoken line: the title, then a short preview`);
    } else {
      if (!get(fl, "voiceCharacterName") || get(fl, "speakerType").trim().toLowerCase() !== "narrator") {
        E.push(`${lab}: a spoken card needs voiceCharacterName (the narrator) and speakerType: narrator`);
      }
      const norm = (t) => t.toLowerCase().replace(/[:,;.\-—–]/g, " ").replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(Boolean);
      const nt = norm(text);
      const ns = norm(spoken);
      if (text && ns.slice(0, nt.length).join(" ") !== nt.join(" ")) {
        W.push(`${lab}: the spoken line should start with the card's title (${text}), written without the colon`);
      }
      if (ns.length > nt.length + 1 && !s.sources.length) {
        W.push(`${lab}: the preview line after the title may state a fact; list its sources under 'Sources cited by this shot' (a line 'No factual claim' if it states none)`);
      }
      if (pyRe("^\\s*chapter\\s+(\\d+|[a-z]+)\\b", "i").test(spoken)) {
        W.push(`${lab}: say the title only, not 'Chapter N'; the number is not printed on the card`);
      }
    }
    if (get(fl, "characters") || get(fl, "products")) E.push(`${lab}: a card has no characters or products`);
    const d = shotSeconds(s, 0);
    const key = { title: "titleCardSeconds", chapter: "bannerSeconds", end: "endCardSeconds" }[kind];
    let setv = 0;
    const parsed = pyFloat(get(brief, key) || "0");
    if (parsed === null) E.push(`1_Brief.md: ${key} must be a number of seconds`);
    else setv = parsed;
    if (!d) E.push(`${lab}: give the card's seconds on the first description line ('| 8s |')`);
    else if (setv) {
      if (d !== setv) E.push(`${lab}: the ${kind} card is ${fmtG(d)}s but the brief sets ${key}: ${fmtG(setv)}`);
    } else if (sps && d !== sps && d !== 2 * sps) {
      E.push(`${lab}: the ${kind} card is ${fmtG(d)}s; a card is one shot (${fmtG(sps)}s) or two (${fmtG(2 * sps)}s) unless the brief sets ${key}`);
    }
    if (kind === "end" && d && !(d >= 5 && d <= 20)) E.push(`${lab}: the end card is ${fmtG(d)}s; it must be 5 to 20 seconds`);
    const pr = get(fl, "prompt");
    if (kind === "end") {
      if (text || pr.includes('"')) E.push(`${lab}: the end card has no text; remove the quoted words`);
    } else if (!text) {
      E.push(`${lab}: write the card's text on the CARD line, in double quotes`);
    } else if (pyRe("drawn:\\s*app", "i").test(get(fl, "description"))) {
      if (pr.toLowerCase().includes(text.toLowerCase())) E.push(`${lab}: this card is 'drawn: app', so its words stay on the CARD line only; remove "${text}" from the prompt and ask for a plain scene`);
    } else if (!pr.includes(`"${text}"`)) {
      E.push(`${lab}: prompt must contain the card text exactly as on the CARD line: "${text}"`);
    } else if (words(text).length > 6) {
      W.push(`${lab}: card text is ${words(text).length} words; six or fewer is drawn more reliably`);
    }
  }
  const secs = beats.map(() => 0);
  const sceneOwner = /* @__PURE__ */ new Map();
  chapters.forEach(([, a, b], i) => {
    for (let n = a; n <= b; n += 1) sceneOwner.set(n, owner[i]);
  });
  for (const s of shots) if (sceneOwner.has(s.scene)) secs[sceneOwner.get(s.scene)] += shotSeconds(s, sps);
  const total = secs.reduce((sum, x) => sum + x, 0);
  const tol = 2 + (shots.length ? 100 / shots.length : 0);
  const spsN = shots.length ? shotSeconds(shots[0], sps) : 0;
  if (shots.length && spsN > 0 && spsN < 10 && shots.length < 2 * nb && get(brief, "extras").toLowerCase().includes("youtube")) {
    W.push(`1_Brief.md: lengthSeconds gives ${shots.length} shots, but structure '${name}' has ${nb} beats and each beat is one chapter; YouTube needs every chapter to be at least 10 seconds, so plan at least ${2 * nb} shots (${Math.trunc(2 * nb * spsN)} seconds)`);
  }
  if (total) {
    beats.forEach((b, i) => {
      const pct = 100 * secs[i] / total;
      if (pct < b.lo - tol || pct > b.hi + tol) W.push(`structure '${name}': beat '${b.name}' takes ${fmtFixed0(pct)}% of the running time; the structure asks for ${fmtG(b.lo)}\u2013${fmtG(b.hi)}%`);
    });
  }
};

// src/scriptgen/types.ts
var DEFAULT_YOUTUBE_LIMITS = {
  titleMax: 100,
  titleWarn: 70,
  descriptionMax: 5e3,
  tagsMax: 500,
  tagsAimMin: 10,
  tagsAimMax: 15,
  hashtagsWarnOver: 5,
  hashtagsIgnoredOver: 60,
  chaptersMin: 3,
  chapterMinSeconds: 10
};

// src/scriptgen/extraLimits.ts
var WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
var numberWord = (n) => Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : String(n);
var commas = (n) => n.toLocaleString("en-US");

// src/scriptgen/checker/youtube.ts
var F = "Extras/YouTube_Metadata.md";
var titleCase = (name) => name.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
var checkYoutube = (text, brief, bible, shots, perScene, E, W, limits = DEFAULT_YOUTUBE_LIMITS) => {
  if (text === void 0) return;
  const parts = text.split(/^## +/m);
  const sec = /* @__PURE__ */ new Map();
  for (const x of parts.slice(1)) {
    const at = x.indexOf("\n");
    sec.set((at < 0 ? x : x.slice(0, at)).trim().toLowerCase(), at < 0 ? "" : x.slice(at + 1));
  }
  const block = (name) => {
    if (!sec.has(name)) {
      E.push(`${F}: section '## ${titleCase(name)}' is missing`);
      return "";
    }
    const m = pyRe("```[^\\n]*\\n(.*?)\\n```", "s").exec(sec.get(name));
    if (!m) {
      E.push(`${F}: section '${name}' has no fenced block`);
      return "";
    }
    return m[1].trim();
  };
  const titlesB = block("titles");
  const desc = block("description");
  const tagsB = block("tags");
  const thumb = block("thumbnail");
  const pinned = block("pinned comment");
  const settings = block("upload settings");
  if (!sec.has("to decide by hand")) E.push(`${F}: section '## To decide by hand' is missing`);
  if (pyRe("<[^<>\\n]{2,60}>").test([titlesB, desc, tagsB, thumb, pinned, settings].join("\n"))) E.push(`${F}: a <...> placeholder from the form is left in`);
  const titles = splitLines(titlesB).filter((l) => l.trim()).map((l) => l.replace(pyRe("^\\d+\\.\\s*"), "").trim());
  if (titlesB && titles.length !== 3) E.push(`${F}: needs exactly three titles, found ${titles.length}`);
  titles.forEach((ti, index) => {
    const n = plen(ti);
    if (n > limits.titleMax) E.push(`${F}: title ${index + 1} is ${n} characters; YouTube allows ${limits.titleMax}`);
    else if (n > limits.titleWarn) W.push(`${F}: title ${index + 1} is ${n} characters; over ${limits.titleWarn} is usually cut off`);
  });
  if (plen(desc) > limits.descriptionMax) E.push(`${F}: description is ${plen(desc)} characters; YouTube allows ${commas(limits.descriptionMax)}`);
  else if (utf8Length(desc) > limits.descriptionMax) W.push(`${F}: description is ${utf8Length(desc)} bytes; the YouTube API counts ${commas(limits.descriptionMax)} bytes, so it may be refused`);
  const got = [...desc.matchAll(pyRe("(?m)^(\\d{1,3}):(\\d\\d)\\s+(\\S.*)$", "g"))].map((m) => [Number(m[1]) * 60 + Number(m[2]), m[3].trim()]);
  const spsParsed = Number(get(brief, "secondsPerShot") || "0");
  const sps = Number.isNaN(spsParsed) ? 0 : spsParsed;
  const want = [];
  for (const r of tableRows(section(bible, "13. Chapters"))) {
    const m = pyRe("(\\d+)\\s*[\u2013-]\\s*(\\d+)").exec(r.length > 1 ? r[1] : "");
    if (m) {
      const a = Number(m[1]);
      let sum = 0;
      for (let n = 1; n < a; n += 1) sum += perScene.get(n) ?? 0;
      want.push(sum);
    }
  }
  const total = [...perScene.values()].reduce((sum, x) => sum + x, 0);
  if (desc) {
    if (got.length < limits.chaptersMin) E.push(`${F}: description needs at least ${numberWord(limits.chaptersMin)} chapter lines (MM:SS Title); found ${got.length}`);
    else {
      const secs = got.map((g) => g[0]);
      if (secs[0] !== 0) E.push(`${F}: the first chapter must be 00:00`);
      const sorted = [...secs].sort((a, b) => a - b);
      if (secs.some((v, i) => v !== sorted[i]) || new Set(secs).size !== secs.length) E.push(`${F}: chapter times must rise`);
      const ends = [...secs.slice(1), total];
      secs.forEach((a, i) => {
        if (ends[i] - a < limits.chapterMinSeconds) E.push(`${F}: the chapter at ${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")} is shorter than ${limits.chapterMinSeconds} seconds`);
      });
      if (want.length && sps && (secs.length !== want.length || secs.some((v, i) => v !== want[i]))) {
        const show = want.map((w) => `${String(Math.floor(Math.trunc(w) / 60)).padStart(2, "0")}:${String(Math.trunc(w) % 60).padStart(2, "0")}`).join(", ");
        E.push(`${F}: chapter times do not match bible \xA713 and the shots; expected ${show}`);
      }
    }
  }
  const urlRe = () => pyRe("https?://[^\\s|)]+", "g");
  const known = new Set(section(bible, "14. Research sources")?.match(urlRe()) ?? []);
  for (const u of desc.match(urlRe()) ?? []) if (!known.has(u.replace(/[.,]+$/, ""))) E.push(`${F}: link not in bible \xA714: ${u}`);
  const tagsH = desc.match(pyRe("(?<!\\S)#\\S+", "g")) ?? [];
  if (tagsH.length > limits.hashtagsIgnoredOver) E.push(`${F}: ${tagsH.length} hashtags; over ${limits.hashtagsIgnoredOver} and YouTube ignores all of them`);
  else if (tagsH.length > limits.hashtagsWarnOver) W.push(`${F}: ${tagsH.length} hashtags; ${limits.hashtagsWarnOver === 5 ? "three to five" : `${limits.hashtagsWarnOver} at most`} is enough`);
  const tags = tagsB.replace(/\n/g, ",").split(",").map((x) => x.trim()).filter(Boolean);
  const cost = tags.reduce((sum, x) => sum + plen(x) + (x.includes(" ") ? 2 : 0), 0) + Math.max(tags.length - 1, 0);
  if (cost > limits.tagsMax) E.push(`${F}: tags use ${cost} characters; YouTube allows ${limits.tagsMax}`);
  if (tags.length && !(tags.length >= limits.tagsAimMin && tags.length <= limits.tagsAimMax)) W.push(`${F}: ${tags.length} tags; ${numberWord(limits.tagsAimMin)} to ${numberWord(limits.tagsAimMax)} is the aim`);
  const kv = /* @__PURE__ */ new Map();
  for (const l of splitLines(`${thumb}
${settings}`)) {
    const at = l.indexOf(":");
    if (at >= 0) kv.set(l.slice(0, at).trim(), l.slice(at + 1).trim());
  }
  const nums = new Set(shots.map((s) => get(s.fields, "shot")));
  if (thumb && !nums.has(kv.get("basedOnShot") ?? "")) E.push(`${F}: basedOnShot '${kv.get("basedOnShot") ?? ""}' is not a shot number in 5_Shots.md`);
  for (const k of ["thumbnailText", "thumbnailPrompt"]) if (thumb && !kv.get(k)) E.push(`${F}: ${k} is empty`);
  if (settings) {
    if (!["yes", "no"].includes(kv.get("madeForKids") ?? "")) E.push(`${F}: madeForKids must be yes or no`);
    if (!["required", "not required", "decide at upload"].includes(kv.get("aiDisclosure") ?? "")) E.push(`${F}: aiDisclosure must be required, not required, or decide at upload`);
    for (const k of ["videoLanguage", "category", "madeForKidsReason", "aiDisclosureReason"]) if (!kv.get(k)) E.push(`${F}: ${k} is empty`);
  }
};

// src/data/filmLookData.ts
var entry = (type, id, label, tintA, tintB, prompt, avoid) => ({ id, label, type, prompt, avoid, tint: [tintA, tintB] });
var FILM_LOOKS = [
  // ---- Complete looks (the primary and secondary) ----
  entry("complete", "vivid", "Vivid", "#e11d48", "#2563eb", "vibrant cinematic look, rich controlled saturation, bold colour separation, clean highlights, detailed shadows, crisp environmental texture, natural skin tones", "saturation clipping, neon foliage, colour bleeding, unnatural skin"),
  entry("complete", "amber", "Amber", "#d97706", "#7c2d12", "warm amber cinematic look, honey-gold highlights, restrained burnt-orange undertones, gentle contrast, soft highlight roll-off, organic fine texture, preserved skin tones, warm shadows", "excessive orange cast, yellow skin, muddy brown shadows, artificial glow"),
  entry("complete", "charcoal", "Charcoal", "#52525b", "#18181b", "restrained charcoal cinematic look, graphite and slate tones, low saturation, controlled highlights, deep but detailed shadows, elegant tonal separation, fine texture", "crushed blacks, grey skin, muddy shadows, unnecessary fog"),
  entry("complete", "teal", "Teal", "#0f766e", "#f59e0b", "cool teal cinematic look, teal shadows with restrained warm highlights, modern colour separation, clean contrast, protected skin tones", "cyan skin, an overall blue-green tint, over-graded colour"),
  entry("complete", "natural", "Natural", "#84a98c", "#d6c9a8", "natural cinematic look, true-to-life colour, balanced contrast, gentle highlight roll-off, realistic materials, honest skin tones, plausible light", "stylised colour, heavy grading, artificial effects"),
  entry("complete", "neutral-clean", "Neutral Clean", "#d4d4d8", "#a1a1aa", "neutral clean cinematic look, accurate white balance, even tonal response, crisp detail, no colour cast, restrained contrast, clean surfaces", "colour casts, heavy grain, bloom, stylisation"),
  entry("complete", "divine-gold", "Divine Gold", "#ca8a04", "#fde68a", "sacred golden cinematic look, warm gold and cream highlights, deep stone shadows, restrained red accents, luminous but grounded light, tactile cloth, stone and metal", "yellow clipping, excessive glow, generic fantasy rays, uncontrolled aura"),
  entry("complete", "prestige-drama", "Prestige Drama", "#44403c", "#a8a29e", "prestige drama look, subtle desaturated palette, soft contrast, motivated naturalistic lighting, fine grain, restrained elegant colour, rich but quiet shadows", "flashy colour, over-sharpening, fake HDR, stylised effects"),
  entry("complete", "cinematic-documentary", "Cinematic Documentary", "#78716c", "#a3b18a", "cinematic documentary look, grounded natural colour, soft-medium contrast, available-light feel, fine organic grain, honest textures, plausible light", "dramatic artificial effects, stylised props, impossible light, plastic skin"),
  entry("complete", "botanical-cinema", "Botanical Cinema", "#3f6212", "#d9f99d", "botanical cinema look, fresh varied greens, warm natural light, tactile leaf and petal detail, soft-medium contrast, gentle depth, natural skin", "uniform green grading, artificial green, random god rays, fantasy glow"),
  entry("complete", "forest-cinema", "Forest Cinema", "#14532d", "#a3a380", "forest cinema look, deep layered greens and earth browns, filtered canopy light, soft atmospheric depth, natural foliage hue variation, quiet low-key mood", "flat green grading, lifted murky shadows, fantasy glow"),
  entry("complete", "monochrome", "Monochrome", "#e5e5e5", "#171717", "monochrome cinematic look, black and white with a full tonal range, deep blacks, clean highlights, preserved detail, rich midtone separation", "flat grey, clipped whites, unreadable blacks"),
  entry("complete", "pastel", "Pastel", "#f9a8d4", "#a5f3fc", "soft pastel cinematic look, light airy colours, low contrast, gentle highlights, clean surfaces, tender mood", "washed-out detail, muddy pastels, harsh contrast"),
  entry("complete", "muted", "Muted", "#a8a29e", "#78716c", "muted cinematic look, restrained desaturated colour, soft contrast, earthy undertones, calm quiet palette, preserved detail", "dull grey cast, lifeless skin, flat light"),
  entry("complete", "neon-night", "Neon Night", "#c026d3", "#06b6d4", "neon night look, saturated magenta, cyan and blue light against a dark neutral environment, wet reflective surfaces, high-contrast urban glow", "colour bleeding, unreadable faces, excessive reflections, neon on every surface"),
  entry("complete", "royal", "Royal", "#4c1d95", "#b45309", "royal jewel-tone look, deep sapphire, burgundy and gold, rich controlled saturation, polished highlights, ceremonial grandeur", "garish colour, flat purple cast, plastic gloss"),
  entry("complete", "obsidian", "Obsidian", "#0a0a0a", "#334155", "obsidian look, glossy near-black tones, cool steel highlights, deep shadow with fine detail kept, sleek restrained palette, sharp edge light", "crushed blacks, loss of subject separation, murky noise"),
  entry("complete", "ethereal", "Ethereal", "#c4b5fd", "#fef3c7", "ethereal look, soft luminous light, pale airy palette, gentle diffusion, floating atmosphere, serene low-contrast tones", "excessive blur, washed-out detail, uncontrolled halos"),
  entry("complete", "dreamlike", "Dreamlike", "#818cf8", "#fbcfe8", "dreamlike look, soft haze, gentle glow, shifting pastel colour, low contrast, slightly surreal softness while subjects stay clear", "heavy blur, loss of subject detail, muddy colour"),
  entry("complete", "melancholic", "Melancholic", "#475569", "#94a3b8", "melancholic look, cool desaturated blues and greys, soft overcast light, quiet low contrast, restrained warmth in skin, still mood", "full darkness, crushed shadows, over-stylised gloom"),
  entry("complete", "nostalgic", "Nostalgic", "#d97706", "#fcd34d", "nostalgic look, warm faded colour, soft highlights, gentle grain, lifted blacks, sunlit memory feeling, kind skin tones", "heavy orange cast, muddy fade, damaged-film artefacts"),
  entry("complete", "romantic-cinema", "Romantic Cinema", "#e11d48", "#fda4af", "romantic cinema look, warm rose and gold tones, soft glowing highlights, tender diffusion, flattering skin, gentle depth", "pink cast, over-smoothed skin, excessive glow"),
  entry("complete", "epic", "Epic", "#7c2d12", "#38bdf8", "epic cinematic look, grand scale, strong contrast, rich earth and sky colour, sweeping natural light, textured landscapes and materials, heroic depth", "generic fantasy glow, oversaturated sky, flat haze"),
  entry("complete", "horror", "Horror", "#14532d", "#0c0a09", "horror look, sickly desaturated colour, deep shadows hiding detail, cold uneasy light, grain, claustrophobic contrast, unsettling stillness", "cartoonish red, constant fog, fully black frames, gore"),
  entry("complete", "science-fiction", "Science Fiction", "#0ea5e9", "#e2e8f0", "science-fiction look, cool clean palette, crisp metallic highlights, controlled glow from lit panels and screens, sleek contrast, precise detail", "cliche blue wash, lens-flare overload, plastic surfaces"),
  entry("complete", "western", "Western", "#b45309", "#fcd34d", "western look, dusty warm earth tones, hard sun, sun-bleached highlights, tanned textures, wide open light, grit and grain", "orange-teal grading, clean modern gloss, over-dramatic dust"),
  entry("complete", "noir", "Noir", "#262626", "#a3a3a3", "noir look, high-contrast low-key lighting, deep black shadows, hard directional light, shafts and slatted shadow, wet streets, smoky air, restrained or black-and-white colour", "flat lighting, crushed detail, colour pop, over-the-top fog"),
  entry("complete", "luxury", "Luxury", "#1c1917", "#d4af37", "luxury look, rich deep blacks, polished gold and cream highlights, refined soft contrast, immaculate surfaces, elegant restraint", "garish gold, plastic gloss, over-bright highlights"),
  entry("complete", "premium-digital", "Premium Digital", "#334155", "#e2e8f0", "premium digital cinema look, very clean high-resolution image, wide dynamic range, accurate colour, smooth tonal gradation, fine controlled detail", "over-sharpening, fake HDR, banding, plastic skin"),
  entry("complete", "sacred-amber", "Sacred Amber", "#b45309", "#fed7aa", "sacred amber look, warm lamp and fire-lit tones, honey-gold light on stone and cloth, quiet reverent shadows, gentle smoke only when the scene has it", "automatic divine rays, orange clipping, modern objects"),
  // ---- Palettes (layered; one at a time) ----
  entry("palette", "palette-emerald", "Emerald", "#047857", "#6ee7b7", "emerald colour family, deep rich greens with cool jade highlights, other colours kept neutral", "neon green, flat green cast"),
  entry("palette", "palette-crimson", "Crimson", "#991b1b", "#fca5a5", "crimson colour family, deep reds with warm rose highlights, other colours restrained", "red skin, saturation clipping"),
  entry("palette", "palette-cobalt", "Cobalt", "#1d4ed8", "#93c5fd", "cobalt colour family, clear deep blues with pale sky highlights, other colours restrained", "blue skin, flat blue cast"),
  entry("palette", "palette-violet", "Violet", "#6d28d9", "#c4b5fd", "violet colour family, soft purples and lilac highlights, other colours restrained", "purple skin, muddy mauve"),
  entry("palette", "palette-rose", "Rose", "#be185d", "#fbcfe8", "rose colour family, dusty pinks with warm cream highlights, other colours restrained", "pink skin cast, candy colour"),
  entry("palette", "palette-gold", "Gold", "#a16207", "#fde047", "gold colour family, warm metallic yellows and cream highlights, other colours restrained", "yellow clipping, tarnished mud"),
  entry("palette", "palette-silver", "Silver", "#9ca3af", "#f3f4f6", "silver colour family, cool grey and platinum tones, bright clean highlights, other colours restrained", "dull flat grey, lifeless skin"),
  entry("palette", "palette-sepia", "Sepia", "#78350f", "#fcd9a8", "sepia colour family, warm brown monochrome tones with cream highlights", "muddy brown, yellow skin"),
  entry("palette", "palette-ivory", "Ivory", "#e7e5e4", "#fef3c7", "ivory colour family, soft creams and warm whites, gentle shadow, other colours restrained", "yellowed whites, washed-out detail"),
  entry("palette", "palette-earth", "Earth", "#78350f", "#a3a380", "earth colour family, clay, sand, moss and bark tones, natural materials, muted and grounded", "dirty brown cast, flat khaki"),
  entry("palette", "palette-ice", "Ice", "#0e7490", "#e0f2fe", "ice colour family, pale cold blues and white-cyan highlights, crisp clean air, other colours restrained", "cyan skin, over-cooled shadows"),
  entry("palette", "palette-tropical", "Tropical", "#059669", "#f472b6", "tropical colour family, lush greens, turquoise and warm coral accents, bright sunlit saturation", "neon clipping, plastic colour"),
  // ---- Atmosphere (layered; one at a time) ----
  entry("atmosphere", "atmosphere-mist", "Mist", "#cbd5e1", "#f1f5f9", "light mist in the air, soft depth layers, gentle diffusion in the distance", "thick fog, loss of subject detail"),
  entry("atmosphere", "atmosphere-haze", "Haze", "#d6d3d1", "#fde68a", "thin atmospheric haze, softened distance, gentle glow around light sources", "milky washed-out image"),
  entry("atmosphere", "atmosphere-rain", "Rain", "#475569", "#94a3b8", "falling rain, wet surfaces with reflections, damp air, muted sky", "cartoon streaks, drenched lens"),
  entry("atmosphere", "atmosphere-dust", "Dust", "#a16207", "#fde68a", "fine dust floating in the light, dry air, warm dry texture", "dirty smog, murky air"),
  entry("atmosphere", "atmosphere-smoke", "Smoke", "#57534e", "#d6d3d1", "thin drifting smoke, layered haze where the scene has a source of it, soft shafts of light", "smoke on every shot, hidden subjects"),
  entry("atmosphere", "atmosphere-particles", "Particles", "#a5b4fc", "#fef9c3", "sparse floating particles catching the light, calm air, subtle depth", "noise-like speckle, constant sparkle"),
  // ---- Film and medium (layered; one at a time). Names with "-inspired" are labels only; the prompt is generic. ----
  entry("film", "film-35mm-organic", "35mm Organic", "#a8a29e", "#d6d3d1", "35mm film character, organic fine grain, natural colour, soft highlight roll-off, gentle halation on bright edges", "digital sharpness, plastic skin, heavy damage"),
  entry("film", "film-16mm-documentary", "16mm Documentary", "#78716c", "#a8a29e", "16mm film character, visible grain, slightly soft detail, natural colour, handheld documentary feel", "overly clean image, over-sharpening, visible film frame borders"),
  entry("film", "film-super-8", "Super 8 Memory", "#b45309", "#fcd34d", "Super 8 home-movie character, coarse grain, soft detail, warm faded colour, gentle gate wobble feel, lifted blacks", "modern sharpness, heavy scratches, visible film frame borders or sprocket holes"),
  entry("film", "film-large-format", "Large Format Film", "#57534e", "#e7e5e4", "large-format film character, very fine grain, rich tonal gradation, deep clean detail, smooth shallow focus", "digital over-sharpening, noise"),
  entry("film", "film-fine-grain", "Fine Grain Cinema", "#a1a1aa", "#e4e4e7", "fine film grain, smooth tonal response, clean cinematic texture", "heavy noise, plastic smoothing"),
  entry("film", "film-heavy-grain", "Heavy Grain Cinema", "#52525b", "#a1a1aa", "heavy visible film grain, rough tactile texture, slightly lowered clarity, gritty tone", "flickering grain, digital noise look"),
  entry("film", "film-faded", "Faded Film", "#a8a29e", "#e7e5e4", "faded film print, lifted blacks, softened colours, gentle grain, aged warmth", "dirty brown cast, heavy damage"),
  entry("film", "film-archive-print", "Archive Print", "#78716c", "#d6d3d1", "archival print character, softened contrast, slight fade, fine dust and light wear, period feel", "distracting scratches, flicker, visible borders"),
  entry("film", "film-technicolor-inspired", "Technicolor-inspired", "#dc2626", "#0891b2", "three-strip saturated colour print character, rich reds, cyans and yellows, bold clean colour, bright theatrical light, soft glow in highlights", "muddy colour, modern digital cleanliness"),
  entry("film", "film-portra-inspired", "Portra-inspired", "#f9a8d4", "#fcd9a8", "soft colour-negative portrait film character, gentle contrast, creamy highlights, warm flattering skin tones, fine grain, pastel-leaning colour", "strong colour cast, harsh contrast"),
  entry("film", "film-ektar-inspired", "Ektar-inspired", "#dc2626", "#16a34a", "fine-grain high-saturation colour-negative film character, punchy clean colour, strong reds and greens, crisp detail", "neon colour, skin turning red"),
  entry("film", "film-ektachrome-inspired", "Ektachrome-inspired", "#0284c7", "#fde68a", "colour-reversal slide film character, clean bright colour, cool-leaning blues, crisp contrast, fine grain", "over-contrasty clipping, harsh shadows"),
  entry("film", "film-fuji-inspired", "Fuji-inspired", "#16a34a", "#38bdf8", "cool-green colour film character, fresh greens and soft blues, gentle contrast, clean fine grain, neutral skin", "green skin, over-cooled shadows"),
  entry("film", "film-cinestill-inspired", "CineStill-inspired Night", "#ef4444", "#0ea5e9", "tungsten-balanced night film character, cool blue shadows, red halation glowing around bright lights, fine grain", "red cast over the whole frame, heavy bloom"),
  entry("film", "film-bleach-bypass", "Bleach Bypass", "#6b7280", "#d1d5db", "bleach-bypass print character, desaturated colour, high contrast, silvery highlights, gritty texture", "crushed blacks, grey skin"),
  entry("film", "film-cross-process", "Cross-Process", "#16a34a", "#f59e0b", "cross-processed film character, shifted colour with green-cyan shadows and warm yellow highlights, punchy contrast", "unreadable skin tones, noisy colour"),
  entry("film", "film-polaroid", "Polaroid Memory", "#fcd34d", "#fda4af", "instant-photo character, soft focus, creamy faded colour, lifted blacks, gentle vignette, warm memory feel", "a visible photo border or frame, heavy damage"),
  entry("film", "film-vhs", "VHS Retro", "#7c3aed", "#38bdf8", "analogue video tape character, soft low-resolution detail, slight colour bleed, scanline softness, muted colour", "flickering distortion, rolling bars"),
  // ---- Tonal (layered; one at a time) ----
  entry("tonal", "tonal-high-contrast", "High Contrast", "#171717", "#fafafa", "high tonal contrast, deep blacks and bright highlights, strong separation, detail kept in both", "crushed blacks, clipped whites"),
  entry("tonal", "tonal-soft-contrast", "Soft Contrast", "#a8a29e", "#e7e5e4", "soft gentle contrast, smooth tonal transitions, lifted shadows, calm highlights", "flat grey image, lost depth"),
  entry("tonal", "tonal-matte", "Matte", "#78716c", "#d6d3d1", "matte tonal response, lifted black point, softened highlights, flat velvety finish", "milky blacks, washed-out colour"),
  entry("tonal", "tonal-low-key", "Low Key", "#0a0a0a", "#525252", "low-key tonal response, mostly dark frame, deep shadows, small controlled areas of light", "fully black frames, hidden subjects"),
  entry("tonal", "tonal-high-key", "High Key", "#fafafa", "#e5e5e5", "high-key tonal response, bright even frame, minimal shadows, open clean exposure", "blown-out highlights, lost skin detail"),
  // ---- Optical (layered; up to three at once) ----
  entry("optical", "optical-bloom", "Bloom", "#fde68a", "#fef9c3", "visible soft bloom: bright lights, neon signs and street lamps glow with a luminous halo that spreads into the surrounding darkness", "overall haze, lost detail in highlights"),
  entry("optical", "optical-halation", "Halation", "#fb923c", "#fecaca", "visible warm halation: a glowing orange-red fringe around every bright light and bright edge, like light scattering in the film", "red glow on everything, an orange cast over the whole picture"),
  entry("optical", "optical-lens-flare", "Lens Flare", "#38bdf8", "#fef08a", "natural lens flare from visible light sources, soft streaks and a gentle veiling glow", "flare on every shot, unmotivated flare"),
  entry("optical", "optical-anamorphic-flare", "Anamorphic Flare", "#3b82f6", "#a5f3fc", "horizontal anamorphic light streaks from bright sources, oval highlights, wide cinematic feel", "streaks across faces, constant streaks"),
  entry("optical", "optical-light-leak", "Light Leak", "#f97316", "#fde047", "soft warm light leaks washing over the frame edges, subtle analogue accident", "covering the subject, strobing"),
  entry("optical", "optical-soft-glow", "Soft Glow", "#fde68a", "#f5d0fe", "soft diffusion glow, gentle softening of highlights, dreamy skin", "blur, lost detail"),
  entry("optical", "optical-vignette", "Vignette", "#171717", "#a3a3a3", "gentle natural vignette, edges slightly darker, attention drawn to the centre", "a heavy dark ring, random vignetting"),
  entry("optical", "optical-bokeh", "Bokeh", "#fbbf24", "#818cf8", "shallow depth of field with smooth round bokeh in the background lights, subject sharp", "busy swirling bokeh, soft subject")
];
var FILM_LOOK_BY_ID = new Map(FILM_LOOKS.map((look) => [look.id, look]));

// src/services/filmLook.ts
var DEFAULT_FILM_LOOK_INTENSITY = 50;
var MIN_SECONDARY_SHARE = 10;
var MAX_SECONDARY_SHARE = 50;
var MAX_FILM_LOOK_LAYERS = 5;
var MAX_LAYERS_PER_TYPE = { optical: 3 };
var capOfType = (type) => MAX_LAYERS_PER_TYPE[type] ?? 1;
var MAX_LOCKED_PROMPT_LENGTH = 4e3;
var FILM_LOOK_BANDS = [
  { max: 0, label: "Off", phrase: "" },
  { max: 20, label: "Subtle", phrase: "a subtle hint of" },
  { max: 40, label: "Light", phrase: "a light, restrained" },
  { max: 60, label: "Balanced", phrase: "a clearly visible" },
  { max: 80, label: "Strong", phrase: "a strong, dominant" },
  { max: 100, label: "Extreme", phrase: "a highly stylised, extreme" }
];
var clampIntensity = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_FILM_LOOK_INTENSITY;
  return Math.min(100, Math.max(0, Math.round(number)));
};
var filmLookIntensity = (settings) => settings && settings.intensity !== void 0 ? clampIntensity(settings.intensity) : DEFAULT_FILM_LOOK_INTENSITY;
var filmLookBand = (intensity) => FILM_LOOK_BANDS.find((band) => intensity <= band.max) || FILM_LOOK_BANDS[FILM_LOOK_BANDS.length - 1];
var entryOf = (id, type) => {
  const found = id ? FILM_LOOK_BY_ID.get(id) : void 0;
  return found && (!type || found.type === type) ? found : void 0;
};
var normalizeFilmLook = (settings) => {
  const primary = entryOf(settings?.primaryId, "complete");
  const secondary = entryOf(settings?.secondaryId, "complete");
  const countByType = /* @__PURE__ */ new Map();
  const layers = [];
  for (const id of settings?.layerIds || []) {
    const layer = entryOf(id);
    if (!layer || layer.type === "complete" || layers.includes(layer.id)) continue;
    const used = countByType.get(layer.type) || 0;
    if (used >= capOfType(layer.type)) continue;
    countByType.set(layer.type, used + 1);
    layers.push(layer.id);
  }
  const base = {
    ...primary ? { primaryId: primary.id } : {},
    ...secondary && secondary.id !== primary?.id && primary ? { secondaryId: secondary.id } : {},
    ...secondary && secondary.id !== primary?.id && primary && typeof settings?.secondaryShare === "number" && Number.isFinite(settings.secondaryShare) ? { secondaryShare: Math.max(MIN_SECONDARY_SHARE, Math.min(MAX_SECONDARY_SHARE, Math.round(settings.secondaryShare))) } : {},
    ...layers.length ? { layerIds: layers.slice(0, MAX_FILM_LOOK_LAYERS) } : {},
    intensity: filmLookIntensity(settings),
    ...settings?.sceneAdapt === true ? { sceneAdapt: true } : {}
  };
  if (!settings?.locked) return base;
  const stored = typeof settings.lockedPrompt === "string" ? settings.lockedPrompt.trim().slice(0, MAX_LOCKED_PROMPT_LENGTH) : "";
  const frozen = stored || liveFilmLookPrompt(base);
  return { ...base, locked: true, ...frozen ? { lockedPrompt: frozen } : {} };
};
var liveFilmLookPrompt = (clean2) => {
  if (filmLookIntensity(clean2) === 0 || !clean2.primaryId && !(clean2.layerIds && clean2.layerIds.length)) return "";
  const band = filmLookBand(filmLookIntensity(clean2));
  const primary = entryOf(clean2.primaryId);
  const secondary = entryOf(clean2.secondaryId);
  const layers = (clean2.layerIds || []).map((id) => entryOf(id)).filter((entry2) => Boolean(entry2));
  const parts = [];
  const share = secondary && primary && clean2.secondaryShare ? clean2.secondaryShare : void 0;
  if (primary && secondary && share) parts.push(`film look, ${band.phrase} blend of ${100 - share} percent ${primary.prompt} with ${share} percent ${secondary.prompt}`);
  else if (primary) parts.push(`film look, ${band.phrase} ${primary.prompt}`);
  else parts.push(`film look layers at ${band.label.toLowerCase()} strength`);
  if (secondary && !share) parts.push(`with a lighter secondary touch of ${secondary.prompt}`);
  for (const layer of layers) parts.push(layer.prompt);
  parts.push("the same palette, tonal response, texture and grain across every shot, stable and without flicker, scene facts, subjects, period and action unchanged");
  const avoid = Array.from(new Set([primary, secondary, ...layers].flatMap((entry2) => entry2 ? entry2.avoid.split(",").map((item) => item.trim()).filter(Boolean) : [])));
  if (avoid.length) parts.push(`avoid ${avoid.join(", ")}`);
  return parts.join(", ");
};
var foldName = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");
var resolveFilmLookId = (value, type) => {
  const written = typeof value === "string" ? value.trim() : "";
  const folded = foldName(written);
  if (!folded) return void 0;
  const found = FILM_LOOKS.find((look) => look.id === written || foldName(look.id) === folded || foldName(look.label) === folded);
  if (!found) return void 0;
  if (type === "layer") return found.type === "complete" ? void 0 : found.id;
  return !type || found.type === type ? found.id : void 0;
};

// src/services/shotFilmLook.ts
var FILM_LOOK_OVERRIDE_REASON_MAX = 160;
var normalizeFilmLookOverride = (value) => {
  if (!value || typeof value !== "object") return void 0;
  const raw = value;
  const reason = typeof raw.reason === "string" ? raw.reason.replace(/\s+/g, " ").trim().slice(0, FILM_LOOK_OVERRIDE_REASON_MAX) : "";
  if (raw.mode === "off") return reason ? { mode: "off", reason } : { mode: "off" };
  if (raw.mode === "strength") {
    const number = typeof raw.intensity === "number" && Number.isFinite(raw.intensity) ? raw.intensity : void 0;
    if (number === void 0) return void 0;
    const intensity = Math.max(1, Math.min(100, Math.round(number)));
    return reason ? { mode: "strength", intensity, reason } : { mode: "strength", intensity };
  }
  return void 0;
};

// src/services/filmLookPackage.ts
var FILM_LOOK_PACKAGE_KEYS = ["filmLook", "filmLookSecondary", "filmLookSecondaryShare", "filmLookLayers", "filmLookIntensity", "filmLookLocked", "filmLookSceneAdapt"];
var EMPTY = /^(none|n\/a|null|nil|-|—|–)?$/i;
var clean = (value) => {
  const trimmed = (value || "").trim();
  return EMPTY.test(trimmed) ? void 0 : trimmed;
};
var yes = (value) => {
  const t = clean(value)?.toLowerCase();
  if (!t) return void 0;
  if (/^(yes|true|on|1)$/.test(t)) return true;
  if (/^(no|false|off|0)$/.test(t)) return false;
  return void 0;
};
var parseFilmLookFields = (fields) => {
  const warnings = [];
  const primaryText = clean(fields.filmLook);
  const secondaryText = clean(fields.filmLookSecondary);
  const layersText = clean(fields.filmLookLayers);
  const intensityText = clean(fields.filmLookIntensity);
  const shareText = clean(fields.filmLookSecondaryShare);
  const lockedText = clean(fields.filmLookLocked);
  const sceneText = clean(fields.filmLookSceneAdapt);
  if (!primaryText && !secondaryText && !layersText && !intensityText && !shareText && !lockedText && !sceneText) return { warnings };
  const draft = {};
  if (primaryText) {
    const id = resolveFilmLookId(primaryText, "complete");
    if (id) draft.primaryId = id;
    else warnings.push(`Project look: filmLook "${primaryText}" is not a complete film look, so it was left out.`);
  }
  if (secondaryText) {
    const id = resolveFilmLookId(secondaryText, "complete");
    if (!id) warnings.push(`Project look: filmLookSecondary "${secondaryText}" is not a complete film look, so it was left out.`);
    else if (!draft.primaryId) warnings.push("Project look: filmLookSecondary needs a filmLook (the primary), so it was left out.");
    else draft.secondaryId = id;
  }
  if (layersText) {
    const ids = [];
    for (const name of layersText.split(/[;,]/).map((item) => item.trim()).filter((item) => !EMPTY.test(item))) {
      const id = resolveFilmLookId(name, "layer");
      if (id) ids.push(id);
      else warnings.push(`Project look: filmLookLayers "${name}" is not a film look layer (palette, atmosphere, film, tonal or optical), so it was left out.`);
    }
    if (ids.length) draft.layerIds = ids;
  }
  if (intensityText) {
    const value = Number(intensityText);
    if (Number.isFinite(value) && value >= 0 && value <= 100) draft.intensity = value;
    else warnings.push(`Project look: filmLookIntensity "${intensityText}" must be a number from 0 to 100, so the default was kept.`);
  }
  if (shareText) {
    const value = Number(shareText);
    if (Number.isFinite(value) && value >= 10 && value <= 50 && draft.secondaryId) draft.secondaryShare = value;
    else warnings.push(`Project look: filmLookSecondaryShare "${shareText}" must be 10 to 50 and needs a secondary look, so it was left out.`);
  }
  if (lockedText) {
    const value = yes(lockedText);
    if (value === void 0) warnings.push(`Project look: filmLookLocked "${lockedText}" must be yes or no, so it was left out.`);
    else if (value) draft.locked = true;
  }
  if (sceneText) {
    const value = yes(sceneText);
    if (value === void 0) warnings.push(`Project look: filmLookSceneAdapt "${sceneText}" must be yes or no, so it was left out.`);
    else if (value) draft.sceneAdapt = true;
  }
  const settings = normalizeFilmLook(draft);
  if (!settings.primaryId && !settings.layerIds?.length) return { warnings };
  return { settings, warnings };
};
var parseFilmLookOverrideText = (value) => {
  const [head, ...rest] = value.split("|");
  const reason = rest.join("|").trim();
  const mode = head.trim().toLowerCase().replace(/\s+/g, " ");
  if (mode === "project" || mode === "follow project") return null;
  if (mode === "off") return normalizeFilmLookOverride({ mode: "off", reason });
  const strength = /^strength:?\s*(\d{1,3})$/.exec(mode);
  if (strength) return normalizeFilmLookOverride({ mode: "strength", intensity: Number(strength[1]), reason });
  return void 0;
};

// src/scriptgen/checker/filmLook.ts
var EMPTY2 = /^(none|n\/a|null|nil|-|—|–)?$/i;
var fencedBlockTexts = (text) => {
  const blocks = [];
  let current = null;
  for (const line of splitLines(text)) {
    if (line.trim().startsWith("```")) {
      if (current) {
        blocks.push(current.join("\n"));
        current = null;
      } else current = [];
      continue;
    }
    if (current) current.push(line);
  }
  return blocks;
};
var filmLookWarnings = (bible) => {
  const look = section(bible, "9. Project-wide look");
  if (look === null) return [];
  const blocks = fencedBlockTexts(look);
  const first = blocks.length ? kvDict(blocks[0]) : /* @__PURE__ */ new Map();
  const later = blocks.slice(1).map((block) => kvDict(block));
  const value = (key) => {
    for (const block of [...later].reverse()) {
      const found = block.get(key);
      if (found) return found;
    }
    return first.get(key);
  };
  const { warnings } = parseFilmLookFields(Object.fromEntries(FILM_LOOK_PACKAGE_KEYS.map((key) => [key, value(key)])));
  return warnings.map((warning) => `3_Production_Bible.md \xA79a: ${warning.replace(/^Project look: /, "")}`);
};
var filmOverrideWarning = (label, value) => {
  const written = value.trim();
  if (EMPTY2.test(written)) return null;
  if (parseFilmLookOverrideText(written) !== void 0) return null;
  return `${label}: filmLookOverride "${written}" was not understood. Write "off" or "strength 90", with a reason after a bar: "off | flashback".`;
};

// src/data/cameraFeel.ts
var NONE = { id: "none", label: "Auto", prompt: "" };
var FOCUS_OPTIONS = [
  NONE,
  { id: "shallow", label: "Shallow depth of field", prompt: "shallow depth of field, the subject sharp and the background softly blurred" },
  { id: "deep", label: "Deep focus", prompt: "deep focus, foreground and background both sharp" },
  { id: "soft", label: "Soft focus", prompt: "soft focus, a gentle glow and low contrast" },
  { id: "rack-subject", label: "Rack focus to the subject", prompt: "the focus shifts from the blurred foreground to the sharp subject", note: "Many video models cannot change focus inside one clip. Test before relying on it." },
  { id: "pull-between", label: "Focus pull between two subjects", prompt: "the focus pulls from the first subject to the second", note: "Many video models cannot change focus inside one clip. Test before relying on it." },
  { id: "held", label: "Focus held on the subject", prompt: "focus stays locked on the subject the whole time, no focus hunting or breathing" }
];
var STABILITY_OPTIONS = [
  NONE,
  { id: "locked", label: "Locked-off tripod", prompt: "locked-off camera on a tripod, completely steady frame" },
  { id: "gimbal", label: "Smooth gimbal", prompt: "smooth gimbal motion, floating and free of jitter" },
  { id: "subtle-handheld", label: "Subtle handheld", prompt: "subtle handheld, slight natural sway" },
  { id: "strong-handheld", label: "Strong handheld", prompt: "strong handheld, energetic and shaky, the operator is moving" },
  { id: "found-footage", label: "Found-footage shake", prompt: "raw found-footage handheld, rough and unsteady shake", note: "Strong shake can blur faces and details in some models." }
];
var PACE_OPTIONS = [
  NONE,
  { id: "very-slow", label: "Very slow", prompt: "the camera moves very slowly and smoothly", note: "Too slow can come out as almost no movement." },
  { id: "slow", label: "Slow", prompt: "the camera moves slowly" },
  { id: "steady", label: "Steady", prompt: "the camera moves at a steady, even speed" },
  { id: "brisk", label: "Brisk", prompt: "the camera moves briskly" },
  { id: "fast", label: "Fast", prompt: "the camera moves fast" },
  { id: "very-fast", label: "Very fast", prompt: "the camera moves very fast, with urgency" }
];

// src/services/audioPolicy.ts
var AUDIO_POLICIES = [
  { id: "auto", label: "Automatic (as the shot needs)", hint: `Keeps today's behaviour: the model makes sound where the model setting says so. With Recorded voiceover, it follows "Clip sound under the narration" on the Filming page.` },
  { id: "narration-only", label: "Narration only", hint: "Only the recorded narration is heard; the video model makes no sound, and a clip that has some anyway is cleared after filming (desktop app)." },
  { id: "ambience-only", label: "Ambience only (may still contain some music)", hint: 'Room sound and effects from the video model, with no voice and no music. Video models have no "effects but no music" switch, so this rests on the prompt and a clip may still have some music.' },
  { id: "dialogue-only", label: "Dialogue only", hint: "Spoken lines and natural room sound; no music." },
  { id: "no-music", label: "No music", hint: "Sound from the model is allowed but the prompt says no music or score." },
  { id: "silent", label: "Silent", hint: "No sound from the model at all: a clip that has some anyway is cleared after filming (desktop app)." },
  { id: "model-audio", label: "Model sound on", hint: "The video model makes the sound it is able to." }
];
var IDS = new Set(AUDIO_POLICIES.map((entry2) => entry2.id));

// src/config/videoResolutionLadder.ts
var VIDEO_RESOLUTION_LADDER = ["480p", "720p", "1080p", "1440p", "2160p"];

// src/scriptgen/shotIds.ts
var VOICE_SOURCES = ["auto", "model", "provider", "none"];
var idsOf = (options) => options.map((o) => o.id).filter((id) => id !== "none");
var FOCUS_IDS = idsOf(FOCUS_OPTIONS);
var STABILITY_IDS = idsOf(STABILITY_OPTIONS);
var PACE_IDS = idsOf(PACE_OPTIONS);
var COMPOSITION_IDS = COMPOSITION_PRESETS.map((entry2) => entry2.id);
var WEATHER_IDS = WEATHER_PRESETS.map((entry2) => entry2.id);
var EYELINE_IDS = EYELINE_PRESETS.map((entry2) => entry2.id);
var SCREEN_SIDE_IDS = SCREEN_SIDE_PRESETS.map((entry2) => entry2.id);
var VIDEO_RESOLUTION_IDS = [...VIDEO_RESOLUTION_LADDER];
var AUDIO_POLICY_IDS = AUDIO_POLICIES.filter((entry2) => entry2.id !== "auto").map((entry2) => entry2.id);

// src/scriptgen/checker/core.ts
var labelsToIds = (options) => new Map(options.map((o) => [o.label, o.id]));
var CAMERAS = labelsToIds(CAMERA_PRESET_OPTIONS);
var LENSES = labelsToIds(LENS_PRESET_OPTIONS);
var SHOT_TYPES = labelsToIds(SHOT_TYPE_PRESET_OPTIONS);
var LIGHTINGS = labelsToIds(LIGHTING_PRESET_OPTIONS);
var MOVES = labelsToIds(CAMERA_MOVEMENT_PRESETS);
var has = (table, value) => [...table.values()].includes(value);
var DNA = {
  directorMode: /* @__PURE__ */ new Set(["intimate", "prestige", "kinetic", "dreamlike", "documentary", "comic", "product_hero"]),
  emotionalVector: /* @__PURE__ */ new Set(["restrained", "tender", "charged", "anxious", "triumphant"]),
  pacingMode: /* @__PURE__ */ new Set(["slow_burn", "measured", "urgent", "hyper_cut"]),
  characterEnergy: /* @__PURE__ */ new Set(["stoic", "playful", "authoritative", "chaotic", "vulnerable", "magnetic"]),
  cameraBehavior: /* @__PURE__ */ new Set(["locked", "gliding", "handheld", "aggressive"]),
  editRhythm: /* @__PURE__ */ new Set(["invisible", "motivated", "music_led", "trailer"]),
  lightingIntent: /* @__PURE__ */ new Set(["natural", "contrast", "golden", "neon", "studio"])
};
var FORMATS = /* @__PURE__ */ new Set([
  "feature",
  "short",
  "microdrama",
  "commercial",
  "music-video",
  "documentary",
  "social",
  "explainer",
  "audiobook",
  "animated-series",
  "podcast",
  "corporate",
  "game-trailer",
  "arch-viz",
  "travel",
  "devotional"
]);
var TRANSITIONS = /* @__PURE__ */ new Set([
  "CROSS_FADE",
  "FADE_TO_BLACK",
  "FADE_TO_WHITE",
  "DIP_TO_WHITE",
  "ZOOM_IN",
  "SWIPE_LEFT",
  "GLITCH_CUT",
  "WHIP_PAN",
  "WHIP_PAN_LEFT",
  "WHIP_PAN_RIGHT",
  "PUSH_UP",
  "PUSH_DOWN",
  "LIGHTNING_FLASH",
  "FILM_BURN"
]);
var SHOT_FIELDS = [
  "shot",
  "sceneNumber",
  "sceneShotNumber",
  "shotLabel",
  "sceneSlugline",
  "environment",
  "characters",
  "products",
  "prompt",
  "description",
  "keyMessage",
  "cameraAngle",
  "shotTypePresetId",
  "lightingPresetId",
  "cameraPresetId",
  "lensPresetId",
  "cameraYaw / cameraPitch",
  "visualTriggers",
  "directorPersonaOverride",
  "creativeDNAOverride",
  "analysisNotes",
  "motionPrompt",
  "cameraMovementPreset",
  "voiceoverText",
  "voiceCharacterName",
  "speakerType",
  "voiceoverDurationSeconds",
  "voiceChangerEnabled"
];
var OPTIONAL_FIELDS = [
  "start / end / duration",
  "transitionOut.type",
  "transitionOut.duration",
  "Scene Map (blocking)",
  "Set Design (3D previs)",
  "Sound \u2014 Music cue",
  "Sound \u2014 SFX / ambience",
  "Avatar (on-camera presenter)",
  "Frame guides",
  "OpenPose composition",
  "Continuity context",
  "filmLookOverride",
  "cameraMovementPreset2",
  "focusStyle",
  "cameraStability",
  "cameraPace",
  "voiceSource",
  "outfitSelections",
  "leaveOut",
  "compositionPresetId",
  "weatherPresetId",
  "eyelinePresetId",
  "screenSideId",
  "focalLengthMm",
  "apertureStop",
  "focusDistanceM",
  "audioPolicy",
  "videoResolution",
  "clipSeconds"
];
var KNOWN = /* @__PURE__ */ new Set([...SHOT_FIELDS, ...OPTIONAL_FIELDS]);
var CHAR_FIELDS = ["name", "description", "prompt"];
var SHEET_FIELDS = [
  "backstory",
  "characterGoals",
  "characterArc",
  "personalityNotes",
  "voiceNotes",
  "speechStyle",
  "gestureNotes",
  "doDontRules",
  "designNotes"
];
var BIBLE_SECTIONS = [
  "3. Project basics",
  "4. Universe",
  "5. Map & Factions",
  "6. Places / Environments",
  "7. Characters",
  "8. Props & Products",
  "9. Project-wide look",
  "10. Director / Creative DNA",
  "13. Chapters",
  "14. Research sources"
];
var ROW_SPLIT = pyRe("^\\|\\s*(S\\d+)\\s*\\|", "gm");
var S0_ROW = pyRe("(?m)^\\|\\s*S0\\s*\\|");
var checkProject = (files, ctx) => {
  const E = [];
  const W = [];
  const names = [["brief", "1_Brief.md"], ["research", "2_Research.md"], ["bible", "3_Production_Bible.md"], ["script", "4_Script.txt"], ["shots", "5_Shots.md"]];
  const txt = {};
  for (const [key, name] of names) {
    const text = files[key];
    if (text === void 0) {
      E.push(`${name} is missing`);
      txt[name] = "";
    } else txt[name] = text.replace(/\r\n?/g, "\n");
  }
  const all = Object.values(txt).join("\n");
  if (["[TBD]", "[TODO]", "[PLACEHOLDER]", "[INSERT"].some((k) => all.includes(k))) {
    E.push("a [TBD] / [TODO] / [PLACEHOLDER] / [INSERT] marker is left in the project files");
  }
  const briefRaw = kvDict(txt["1_Brief.md"]);
  const brief = new Map([...briefRaw].map(([k, v]) => [k, v.replace(pyRe("\\s*\\(default[^)]*\\)\\s*$"), "")]));
  for (const k of ["topic", "niche", "promise", "audience", "lengthSeconds", "secondsPerShot", "productionFormat", "aspectRatio", "narrationLanguage", "visualStyle", "tone"]) {
    if (!get(brief, k)) E.push(`1_Brief.md: '${k}' is empty`);
  }
  if (get(brief, "productionFormat") && !FORMATS.has(get(brief, "productionFormat"))) {
    E.push(`1_Brief.md: productionFormat '${get(brief, "productionFormat")}' is not one of the app's 16 formats`);
  }
  const niche = get(brief, "niche").trim();
  if (niche && niche.toLowerCase() !== "general") {
    const have = sortedStrings(ctx.nicheIds.filter((id) => id !== "HOW_TO_ADD_A_NICHE" && !id.startsWith("_")));
    if (!new Set(have.map((n) => n.toLowerCase())).has(niche.toLowerCase())) {
      W.push(`1_Brief.md: niche '${niche}' is not a file in Niches/ (available: ${have.join(", ")}); write one of those names, or General when the kind of content has no niche file`);
    }
  }
  const research = txt["2_Research.md"];
  const srcIds = new Set([...research.matchAll(ROW_SPLIT)].map((m) => m[1]));
  const srcRows = tableRows(section(research, "Sources")).filter((r) => r.length && /^S\d+$/.test(r[0]));
  if (research && !srcRows.length) E.push("2_Research.md: the Sources table has no rows (S1, S2, \u2026)");
  const withUrl = srcRows.filter((r) => URL_RE.test(r.join(" ")));
  if (srcRows.length && !withUrl.length) W.push("2_Research.md: no source has a real URL (acceptable only for a wholly invented story)");
  for (const r of srcRows) {
    if (!URL_RE.test(r.join(" ")) && r[0] !== "S0" && !r.join(" ").includes("Offline source, cited:")) W.push(`2_Research.md: source ${r[0]} has no URL \u2014 mark it for the user to supply or replace it`);
  }
  const factRows = tableRows(section(research, "Verified facts")).filter((r) => r.length && /^F\d+$/.test(r[0]));
  if (research && !factRows.length) E.push("2_Research.md: the Verified facts table has no rows (F1, F2, \u2026)");
  for (const r of factRows) {
    const cited = r.slice(2).join(" ").match(/S\d+/g) ?? [];
    if (!cited.length) E.push(`2_Research.md: fact ${r[0]} cites no source`);
    for (const c of cited) if (!srcIds.has(c)) E.push(`2_Research.md: fact ${r[0]} cites ${c}, which is not in the Sources table`);
  }
  const bible = txt["3_Production_Bible.md"];
  for (const s of BIBLE_SECTIONS) if (bible && section(bible, s) === null) E.push(`3_Production_Bible.md: section '## ${s}' is missing`);
  if (bible) W.push(...filmLookWarnings(bible));
  const basics = kvDict(section(bible, "3. Project basics") || "");
  for (const k of ["title", "logline", "selectedStyle", "productionFormat"]) {
    if (bible && !get(basics, k)) E.push(`3_Production_Bible.md \xA73: '${k}' is empty`);
  }
  if (get(basics, "productionFormat") && !FORMATS.has(get(basics, "productionFormat"))) {
    E.push(`3_Production_Bible.md \xA73: productionFormat '${get(basics, "productionFormat")}' is not valid`);
  }
  const uni = kvDict(section(bible, "4. Universe") || "");
  for (const k of ["lookNotes", "genre", "tone"]) {
    const v = get(uni, k);
    if (pyRe("\\b(title card|text in the picture|no text|lettering|captions?)\\b", "i").test(v)) {
      W.push(`3_Production_Bible.md \xA74: ${k} names text or a title card; the app puts it on every picture and the image model paints a title. Say how the film looks, and keep text rules out`);
    }
    if ((k === "genre" || k === "lookNotes") && pyRe("\\b(family|families|kids?|children)\\b", "i").test(v.replace(pyRe("family animation", "gi"), ""))) {
      W.push(`3_Production_Bible.md \xA74: ${k} has 'family' or 'kids'; the image model draws families into every picture. Use another word ('gentle adventure')`);
    }
  }
  const rulesText = get(uni, "rules");
  const filmRule = pyRe("(?:^|(?<=[.!?]))\\s*((?:no|never)\\s+(?:shots?|scenes?|frames?|clips?)\\b[^.!?]*)", "i").exec(rulesText);
  if (filmRule) {
    W.push(`3_Production_Bible.md \xA74: rules has a rule about the film ('${filmRule[1].trim()}'); the image model can read it as something to draw. Rules of the universe say how the world works; put rules about what shots show in the Director notes (\xA710)`);
  }
  const dna = kvDict(section(bible, "10. Director / Creative DNA") || "");
  for (const [k, allowed] of Object.entries(DNA)) {
    if (bible && !get(dna, k)) E.push(`3_Production_Bible.md \xA710: '${k}' is empty`);
    else if (get(dna, k) && !allowed.has(get(dna, k))) E.push(`3_Production_Bible.md \xA710: ${k} '${get(dna, k)}' is not an allowed value`);
  }
  const placesBlock = (section(bible, "6. Places / Environments") || "").split("Production-level").pop();
  const envs = /* @__PURE__ */ new Map();
  for (const r of tableRows(placesBlock)) if (r.length && r[0].startsWith("ENV-")) envs.set(r[0], r);
  for (const [code, r] of envs) {
    if (r.length < 5 || !r[1] || !r[2] || !r[3]) E.push(`3_Production_Bible.md \xA76: ${code} needs name, description and prompt`);
    else if (!["auto", "day", "night", "sunset", "sunrise"].includes(r[4])) E.push(`3_Production_Bible.md \xA76: ${code} environmentTimeOfDay '${r[4]}' is not valid`);
  }
  const chars = /* @__PURE__ */ new Map();
  for (const m of (section(bible, "7. Characters") || "").matchAll(pyRe("```\\n(id: .*?)```", "gs"))) {
    const d = kvDict(m[1]);
    if (get(d, "id")) chars.set(get(d, "id"), d);
  }
  for (const [cid, d] of chars) {
    if (!/^(CH|DV)-[A-Z0-9][A-Z0-9-]*$/.test(cid)) E.push(`3_Production_Bible.md \xA77: character id '${cid}' must look like CH-NAME or DV-NAME`);
    for (const k of CHAR_FIELDS) if (!get(d, k)) E.push(`3_Production_Bible.md \xA77: ${cid} '${k}' is empty`);
  }
  const props = /* @__PURE__ */ new Map();
  for (const r of tableRows(section(bible, "8. Props & Products"))) if (r.length && r[0].startsWith("PROP-")) props.set(r[0], r);
  for (const [code, r] of props) {
    if (r.length < 5 || !["prop", "product"].includes(r[1]) || !r[2] || !r[3] || !r[4]) {
      E.push(`3_Production_Bible.md \xA78: ${code} needs type (prop/product), name, description and prompt`);
    } else {
      const pp = r[4];
      const why = [];
      if (pyRe("\\b(family|families|characters?|people|persons?|kids?|children|hands?|held|worn|wearing)\\b", "i").test(pp)) why.push("a word about people");
      if (pyRe("\\b(animation|animated|cinematic|photoreal\\w*|style|render(?:ed)?)\\b.{0,20}\\blook\\b|\\b\\d?D animation\\b|\\bart style\\b", "i").test(pp)) why.push("the project's style");
      if (pyRe("\\b(tower|room|town|street|village|kitchen|forest|garden|shelf|table|window|landscape|sky|background|scene)\\b", "i").test(pp)) why.push("a place");
      if (pyRe("\\b(title|titles|text|lettering|logo|caption|reads|says|sign)\\b", "i").test(pp)) why.push("a word about text");
      if (pyRe("(?<![\\w-])(no|not|never|without|avoid)\\b", "i").test(pp)) why.push("a 'no ...' rule");
      if (words(pp).length > 30) why.push(`${words(pp).length} words`);
      if (why.length) {
        W.push(`3_Production_Bible.md \xA78: the prompt of ${code} has ${why.join(", ")}; the image model draws what it is told about, even in a rule. Describe the object only (what it is, material, colour, details, 12 to 30 words)`);
      }
    }
  }
  const defined = /* @__PURE__ */ new Set([...envs.keys(), ...chars.keys(), ...props.keys()]);
  const charByName = new Map([...chars.keys()].map((c) => [get(chars.get(c), "name"), c]));
  const namesSeen = counter([
    ...[...envs.keys()].map((c) => envs.get(c)[1]),
    ...[...chars.keys()].map((c) => get(chars.get(c), "name")),
    ...[...props.keys()].filter((c) => props.get(c).length > 2).map((c) => props.get(c)[2])
  ]);
  for (const [n, c] of namesSeen) {
    if (n && c > 1) E.push(`3_Production_Bible.md: the name '${n}' is used by ${c} references \u2014 the app links shots by name, so names must be unique`);
  }
  const bibSources = tableRows(section(bible, "14. Research sources")).filter((r) => r.length && r[0]);
  if (bible && withUrl.length && !bibSources.filter((r) => URL_RE.test(r[0])).length) {
    E.push("3_Production_Bible.md \xA714: no research source with a real URL, though 2_Research.md has some");
  }
  for (const r of bibSources) if (!URL_RE.test(r[0])) E.push(`3_Production_Bible.md \xA714: '${r[0].slice(0, 50)}' is not a URL \u2014 only sources with a real URL go in this table`);
  const urlOf = (text) => URL_RE.exec(text)?.[0] ?? null;
  const bibUrls = new Set(bibSources.map((r) => urlOf(r[0])).filter((u) => u !== null));
  const tags = (where, text) => {
    for (const t of text.split(",").map((x) => x.trim()).filter(Boolean)) {
      if (t !== t.toLowerCase() || t.includes(" ")) W.push(`3_Production_Bible.md ${where}: tag '${t}' should be lowercase with no spaces (use a hyphen)`);
    }
  };
  for (const [code, c] of chars) tags(`\xA77 ${code}`, get(c, "tags"));
  for (const r of bibSources) {
    if (r.length > 2) tags("\xA714", r[2]);
    if (r.length > 1 && !(2 <= words(r[1]).length && words(r[1]).length <= 14)) W.push(`3_Production_Bible.md \xA714: source title '${r[1].slice(0, 40)}' should be about 3-10 words`);
  }
  if (get(basics, "title") && !(2 <= words(get(basics, "title")).length && words(get(basics, "title")).length <= 10)) W.push("3_Production_Bible.md \xA73: title should be 3-10 words");
  for (const r of tableRows(section(bible, "4. Universe") || "")) {
    if (r.length > 1 && !r[0].includes("term") && words(r[1]).length > 25) W.push(`3_Production_Bible.md \xA74 glossary: meaning of '${r[0].slice(0, 30)}' is over 25 words`);
  }
  const resUrls = new Set(withUrl.map((r) => urlOf(r.join(" "))).filter((u) => u !== null));
  for (const u of sortedStrings([...bibUrls].filter((x) => !resUrls.has(x)))) E.push(`3_Production_Bible.md \xA714: ${u.slice(0, 60)} is not a source in 2_Research.md`);
  const registry = new Set(codesIn(section(bible, "Reference ID registry") || ""));
  for (const c of sortedStrings([...defined].filter((x) => !registry.has(x)))) W.push(`3_Production_Bible.md: ${c} is not in the Reference ID registry`);
  const shots = parseShots(txt["5_Shots.md"]);
  if (txt["5_Shots.md"] && !shots.length) E.push("5_Shots.md: no shot blocks found (each starts with '### Shot S01-01 \u2014 Scene 1')");
  const err = (s, msg) => {
    E.push(`${s.label}: ${msg}`);
  };
  const widths = counter(shots.map((s) => s.label.split("-")[0].length - 1));
  if (widths.size > 1) E.push(`shotLabel scene width is mixed: ${pyDictRepr(widths)}`);
  else if (shots.length && Math.max(...shots.map((s) => s.scene)) >= 100 && [...widths.keys()][0] < 3) {
    E.push("100 or more scenes but shotLabel uses fewer than three scene digits");
  }
  const used = /* @__PURE__ */ new Set();
  const speakersByScene = /* @__PURE__ */ new Map();
  const sceneSlug = /* @__PURE__ */ new Map();
  const perScene = /* @__PURE__ */ new Map();
  const appear = /* @__PURE__ */ new Map();
  const sawCanon = S0_ROW.test(research);
  shots.forEach((s, index) => {
    const i = index + 1;
    const f = s.fields;
    for (const k of SHOT_FIELDS) if (!f.has(k)) err(s, `field '${k}' is missing (write the label and leave it empty if there is nothing to say)`);
    for (const k of f.keys()) if (!KNOWN.has(k)) W.push(`${s.label}: unknown field '${k}'`);
    for (const [k, v] of f) {
      if (SHOT_FIELDS.includes(k) && v && isPlaceholder(v) && !(k === "cameraMovementPreset" && v === "none")) err(s, `${k}: placeholder word '${v}' \u2014 leave the field empty`);
    }
    if (get(f, "shotLabel") && get(f, "shotLabel") !== s.label) err(s, `shotLabel '${get(f, "shotLabel")}' does not match the heading`);
    if (get(f, "sceneNumber") && get(f, "sceneNumber") !== String(s.scene)) err(s, `sceneNumber '${get(f, "sceneNumber")}' does not match the heading (Scene ${s.scene})`);
    if (parseInt(s.label.split("-")[0].slice(1), 10) !== s.scene) err(s, "the scene digits in the label do not match the scene number");
    if (f.get("shot") !== String(i)) err(s, `shot is '${f.has("shot") ? f.get("shot") : "None"}' but this is shot number ${i} in the file (must be 1, 2, 3 \u2026 with no gaps)`);
    perScene.set(s.scene, (perScene.get(s.scene) || 0) + 1);
    const pos = perScene.get(s.scene);
    if (f.get("sceneShotNumber") !== String(pos) || parseInt(s.label.split("-")[1], 10) !== pos) {
      err(s, `sceneShotNumber / label suffix should be ${pos} (position inside scene ${s.scene})`);
    }
    const slug = get(f, "sceneSlugline");
    if (!SLUG.test(slug)) err(s, `sceneSlugline does not start with INT. / EXT. / INT./EXT. / I/E.: '${slug}'`);
    if (slug.length > 90) err(s, `sceneSlugline is ${slug.length} characters (max 90)`);
    if (!sceneSlug.has(s.scene)) sceneSlug.set(s.scene, slug);
    if (sceneSlug.get(s.scene) !== slug) err(s, "sceneSlugline differs from an earlier shot of the same scene");
    const envCodes = codesIn(get(f, "environment"));
    if (envCodes.length !== 1 || !envCodes[0].startsWith("ENV-") || get(f, "environment").trim() !== envCodes[0]) {
      err(s, `environment must be exactly one ENV- code, got '${get(f, "environment")}'`);
    }
    if (f.has("voiceCharacterId")) err(s, "voiceCharacterId is not a package line any more: write voiceCharacterName with the character's name from 3_Production_Bible.md \xA77");
    const vname = get(f, "voiceCharacterName");
    if (vname) {
      if (!charByName.has(vname)) err(s, `voiceCharacterName '${vname}' is not a character name in 3_Production_Bible.md \xA77`);
      else used.add(charByName.get(vname));
    }
    const kinds = [["environment", ["ENV-"]], ["characters", ["CH-", "DV-"]], ["products", ["PROP-"]]];
    for (const [k, prefixes] of kinds) {
      const v = get(f, k);
      for (const c of codesIn(v)) {
        used.add(c);
        if (!prefixes.some((p) => c.startsWith(p))) err(s, `${k}: ${c} is the wrong kind of code for this field`);
        else if (!defined.has(c)) err(s, `${k}: ${c} is not defined in 3_Production_Bible.md`);
      }
      const leftover = v.replace(CODE, "").replace(/,/g, "").trim();
      if (v && leftover && !isPlaceholder(v)) err(s, `${k}: use codes only, separated by commas \u2014 found '${leftover.slice(0, 40)}'`);
    }
    for (const c of new Set(codesIn(get(f, "characters")))) appear.set(c, (appear.get(c) || 0) + 1);
    const wordCount = words(get(f, "prompt")).length;
    if (!get(f, "prompt")) err(s, "prompt is empty");
    else if (wordCount > 40) err(s, `prompt has ${wordCount} words (max 40)`);
    const desc = get(f, "description");
    for (const tag of ["ACTION:", "AUDIO:"]) if (!desc.includes(tag)) err(s, `description has no ${tag} line`);
    if (!get(f, "keyMessage")) err(s, "keyMessage is empty");
    if (!get(f, "cameraAngle")) err(s, "cameraAngle is empty");
    const yp = get(f, "cameraYaw / cameraPitch");
    const ym = pyRe("^(?:(-?\\d+(?:\\.\\d+)?)\\s*/\\s*(-?\\d+(?:\\.\\d+)?))$").exec(yp);
    if (!ym) err(s, `cameraYaw / cameraPitch '${yp}' must be two numbers, e.g. 0 / -5`);
    else if (!(-180 <= Number(ym[1]) && Number(ym[1]) <= 180 && -60 <= Number(ym[2]) && Number(ym[2]) <= 60)) err(s, `cameraYaw / cameraPitch '${yp}' is out of range (-180..180 / -60..60)`);
    const cam = get(f, "cameraPresetId");
    const lens2 = get(f, "lensPresetId");
    if (cam.includes("/") || lens2.includes("/")) err(s, "camera and lens must be two separate fields");
    const presetFields = [
      ["cameraPresetId", cam, CAMERAS],
      ["lensPresetId", lens2, LENSES],
      ["shotTypePresetId", get(f, "shotTypePresetId"), SHOT_TYPES],
      ["lightingPresetId", get(f, "lightingPresetId"), LIGHTINGS]
    ];
    for (const [field, val, table] of presetFields) {
      if (!val || has(table, val)) continue;
      if (table.has(val)) err(s, `${field} '${val}' is the label; write the id '${table.get(val)}' (see PRESET_IDS.md)`);
      else W.push(`${s.label}: ${field} '${val}' is not in PRESET_IDS.md \u2014 confirm the id in the app`);
    }
    const mv = get(f, "cameraMovementPreset");
    if (mv && !has(MOVES, mv)) {
      if (MOVES.has(mv)) err(s, `cameraMovementPreset '${mv}' is the label; write the id '${MOVES.get(mv)}' (see PRESET_IDS.md)`);
      else err(s, `cameraMovementPreset '${mv}' is not one of the app's sixteen preset ids (see PRESET_IDS.md)`);
    }
    const mv2 = get(f, "cameraMovementPreset2");
    if (mv2 && (!has(MOVES, mv2) || mv2 === "none")) err(s, `cameraMovementPreset2 '${mv2}' is not one of the app's movement preset ids (see PRESET_IDS.md)`);
    if (mv2 && (!mv || mv === "none")) err(s, "cameraMovementPreset2 is set but cameraMovementPreset is empty or none \u2014 a second movement follows a first");
    for (const [name, ids] of [["focusStyle", FOCUS_IDS], ["cameraStability", STABILITY_IDS], ["cameraPace", PACE_IDS]]) {
      const value = get(f, name);
      if (value && !ids.includes(value)) err(s, `${name} '${value}' is not one of the app's ids (${ids.join(", ")})`);
    }
    for (const [name, ids] of [["compositionPresetId", COMPOSITION_IDS], ["weatherPresetId", WEATHER_IDS], ["eyelinePresetId", EYELINE_IDS], ["screenSideId", SCREEN_SIDE_IDS], ["audioPolicy", AUDIO_POLICY_IDS], ["videoResolution", VIDEO_RESOLUTION_IDS]]) {
      const value = get(f, name);
      if (value && !ids.includes(value)) err(s, `${name} '${value}' is not one of the app's ids (${ids.join(", ")})`);
    }
    for (const [name, min, max] of [["focalLengthMm", 8, 800], ["apertureStop", 0.95, 32], ["focusDistanceM", 0.1, 1e3], ["clipSeconds", 1, 60]]) {
      const value = get(f, name);
      if (value && !(Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max)) err(s, `${name} '${value}' must be a number from ${min} to ${max}`);
    }
    const cc = get(f, "Continuity context");
    if (cc && !/^(auto|force on|force off)$/i.test(cc)) err(s, `Continuity context '${cc}' must be Auto, Force On or Force Off`);
    const vs = get(f, "voiceSource");
    if (vs && !VOICE_SOURCES.includes(vs)) err(s, `voiceSource '${vs}' must be one of ${VOICE_SOURCES.join(", ")}`);
    if (vs && !get(f, "voiceoverText")) err(s, "voiceSource is set but voiceoverText is empty");
    const td = get(f, "transitionOut.duration");
    if (td && !pyRe("^(?:\\d+(\\.\\d+)?)$").test(td)) err(s, `transitionOut.duration '${td}' is not a plain number of seconds`);
    if (!mv && !get(f, "motionPrompt")) W.push(`${s.label}: both motionPrompt and cameraMovementPreset are empty \u2014 the shot has no motion direction`);
    const st = get(f, "speakerType");
    const vo = get(f, "voiceoverText");
    const vid = get(f, "voiceCharacterName");
    if (st && !["narrator", "character"].includes(st)) err(s, `speakerType '${st}' must be narrator or character`);
    const d = get(f, "voiceoverDurationSeconds");
    if (vo) {
      if (!vid || !st) err(s, "voiceoverText is set but voiceCharacterName or speakerType is empty");
      if (!pyRe("^(?:\\d+(\\.\\d+)?)$").test(d)) err(s, `voiceoverDurationSeconds '${d}' is not a plain number`);
      if (speakerSegments(vo).length || pyRe("^[A-Z][A-Za-z ]{1,20}: ").test(vo)) err(s, "voiceoverText has a speaker label inside it \u2014 spoken words only, one speaker per shot");
      if (pyRe("\\([^)]{3,}\\)|\\[[^\\]]{3,}\\]").test(vo)) W.push(`${s.label}: voiceoverText seems to contain a stage direction in brackets`);
      speakersByScene.set(s.scene, [...speakersByScene.get(s.scene) || [], vid]);
    } else if (vid || st || d) err(s, "voiceCharacterName / speakerType / voiceoverDurationSeconds are set but voiceoverText is empty");
    if (!["true", "false"].includes(f.get("voiceChangerEnabled"))) err(s, `voiceChangerEnabled must be true or false, got '${get(f, "voiceChangerEnabled")}'`);
    const dv = get(f, "creativeDNAOverride");
    if (dv) {
      const pairs = [...dv.matchAll(pyRe("(\\w+)\\s*:\\s*([\\w-]+)", "g"))];
      if (!pairs.length) err(s, `creativeDNAOverride '${dv}' is not 'field: value' pairs`);
      for (const [, k, v] of pairs) {
        if (k === "notes") continue;
        if (!(k in DNA)) err(s, `creativeDNAOverride field '${k}' does not exist`);
        else if (!DNA[k].has(v)) err(s, `creativeDNAOverride ${k}: '${v}' is not an allowed value`);
      }
    }
    for (const line of s.sources) {
      const u = urlOf(line);
      if (u && bibUrls.size && !bibUrls.has(u)) err(s, `cites ${u.slice(0, 60)}, which is not in bible \xA714`);
    }
    if (get(f, "voiceoverText") && withUrl.length && !sawCanon && !s.sources.length && !s.noFactualClaim) W.push(`${s.label}: has narration but cites no source`);
    const tt = get(f, "transitionOut.type");
    if (tt && !TRANSITIONS.has(tt)) err(s, `transitionOut.type '${tt}' is not a real transition`);
    const filmWarning = filmOverrideWarning(s.label, get(f, "filmLookOverride"));
    if (filmWarning) W.push(filmWarning);
  });
  const nums = shots.map((s) => s.scene);
  if (nums.some((n, i) => i > 0 && n < nums[i - 1])) E.push("5_Shots.md: scenes are out of order");
  const scenes = [...new Set(nums)].sort((a, b) => a - b);
  if (scenes.length && scenes.some((n, i) => n !== i + 1)) E.push("5_Shots.md: scene numbers must run 1, 2, 3 \u2026 with no gaps");
  for (const c of sortedStrings([...defined].filter((x) => !used.has(x)))) W.push(`${c} is defined in the bible but never used in a shot`);
  for (const [cid, n] of appear) {
    if (n >= 2 && chars.has(cid)) {
      if (cid === "CH-NARRATOR" || pyRe("no visual|voice only", "i").test(get(chars.get(cid), "prompt"))) continue;
      const empty = SHEET_FIELDS.filter((k) => !get(chars.get(cid), k));
      if (empty.length) E.push(`3_Production_Bible.md \xA77: ${cid} appears in ${n} shots but its sheet is missing: ${empty.join(", ")}`);
    }
  }
  for (const [cid, d] of chars) {
    const lockList = get(d, "consistencyLocks").split(/[;,\n]/).map((x) => x.trim()).filter(Boolean);
    for (const entry2 of parseLockStates(get(d, "lockStates"), lockList).skipped) {
      W.push(`3_Production_Bible.md \xA77: ${cid} lock state '${entry2}' needs the form 'lock = locked | flexible | scene-dependent | not applicable' for a lock in consistencyLocks`);
    }
  }
  for (const [cid, d] of chars) {
    const rawLocks = get(d, "consistencyLocks");
    if (rawLocks.includes(",") && !rawLocks.includes(";")) {
      W.push(`3_Production_Bible.md \xA77: ${cid} consistencyLocks has commas and no semicolon, so the app reads it as ONE lock; separate the locks with semicolons (a; b; c)`);
    }
    const lockWords = rawLocks.split(/\s+/).filter(Boolean).length;
    if (ctx.lockWordLimit && lockWords > ctx.lockWordLimit) {
      W.push(`3_Production_Bible.md \xA77: ${cid} consistencyLocks has ${lockWords} words; keep it to ${ctx.lockWordLimit} or fewer (3 or 4 short details), because every shot repeats it in a prompt of 40 words at most`);
    }
  }
  const castNames = new Set([...chars.values()].map((d) => get(d, "name").trim().toLowerCase()).filter(Boolean));
  for (const [cid, d] of chars) {
    for (const entry2 of get(d, "relationships").split(";").map((x) => x.trim()).filter(Boolean)) {
      const colon = entry2.indexOf(":");
      if (colon <= 0 || !entry2.slice(colon + 1).trim()) {
        W.push(`3_Production_Bible.md \xA77: ${cid} relationship '${entry2}' needs the form 'Name: kind (note)'`);
        continue;
      }
      const who = entry2.slice(0, colon).trim();
      if (!castNames.has(who.toLowerCase())) W.push(`3_Production_Bible.md \xA77: ${cid} has a relationship with '${who}', who is not a character of this bible`);
    }
  }
  const speakerIds = [...new Set([...speakersByScene.values()].flat())];
  for (const cid of speakerIds) {
    if (chars.has(cid) && !(get(chars.get(cid), "voiceNotes") && get(chars.get(cid), "speechStyle"))) E.push(`3_Production_Bible.md \xA77: ${cid} speaks but voiceNotes or speechStyle is empty`);
  }
  const nv = get(brief, "narratorVoice").trim().toLowerCase();
  if (nv) {
    const VT = ["man", "woman", "boy", "girl"];
    const voiceTypes = (text) => new Set(VT.filter((w) => pyRe(`\\b${w}(?:'s)?\\b`, "i").test(text || "")));
    if (!VT.includes(nv)) E.push(`1_Brief.md: narratorVoice '${nv}' must be man, woman, boy or girl`);
    for (const cid of sortedStrings(speakerIds)) {
      if (!chars.has(cid)) continue;
      const ch = chars.get(cid);
      const unseen = pyRe("no visual|voice only", "i").test(get(ch, "prompt"));
      const vn = voiceTypes(get(ch, "voiceNotes"));
      const ds = voiceTypes(get(ch, "description"));
      const where = `3_Production_Bible.md \xA77: ${cid}`;
      if (unseen) {
        const both = /* @__PURE__ */ new Set([...vn, ...ds]);
        if (both.size > 1) E.push(`${where} voiceNotes and description name more than one of man/woman/boy/girl (${sortedStrings(both).join(", ")}); the app then treats the voice as not set`);
        else if (!vn.size || !ds.size) E.push(`${where} is never seen, so voiceNotes and description must each say man, woman, boy or girl`);
        else if (cid === "CH-NARRATOR" && VT.includes(nv) && !(both.size === 1 && both.has(nv))) E.push(`${where} is written as a ${[...both][0]} but the brief sets narratorVoice: ${nv}`);
      } else if (vn.size > 1) E.push(`${where} voiceNotes name more than one of man/woman/boy/girl (${sortedStrings(vn).join(", ")})`);
      else if (!vn.size) W.push(`${where} speaks; say man, woman, boy or girl in voiceNotes so the voice stays the same`);
    }
  }
  for (const [cid, ch] of chars) {
    const ss = get(ch, "speechStyle");
    if (ss && (ss.split(",").length > 4 || words(ss).length > 14 || ss.split(".").length - 1 > 1)) W.push(`3_Production_Bible.md \xA77: ${cid} speechStyle should be 2-4 short descriptors separated by commas`);
  }
  let sps = 0;
  const spsParsed = pyFloat(get(brief, "secondsPerShot"));
  const wantParsed = pyFloat(get(brief, "lengthSeconds"));
  if (spsParsed !== null && wantParsed !== null) {
    sps = spsParsed;
    const have = shots.reduce((sum, s) => sum + shotSeconds(s, sps), 0);
    if (shots.length && Math.abs(have - wantParsed) > Math.max(sps, 0.1 * wantParsed)) W.push(`brief asks for ${fmtG(wantParsed)}s; the ${shots.length} shots add up to ${fmtG(have)}s`);
  }
  const sceneSecs = /* @__PURE__ */ new Map();
  for (const s of shots) sceneSecs.set(s.scene, (sceneSecs.get(s.scene) || 0) + shotSeconds(s, sps));
  for (const s of shots) {
    const d = get(s.fields, "voiceoverDurationSeconds");
    const dn = d ? pyFloat(d) : null;
    const planned = pyFloat(get(brief, "secondsPerShot", "0") || "0");
    if (d && dn !== null && planned !== null && dn > planned && planned > 0) err(s, `voiceoverDurationSeconds ${d} is longer than the planned ${get(brief, "secondsPerShot")}s shot`);
  }
  const covered = [];
  for (const r of tableRows(section(bible, "13. Chapters"))) {
    const m = pyRe("(\\d+)\\s*[\u2013-]\\s*(\\d+)").exec(r.length > 1 ? r[1] : "");
    if (m) for (let n = Number(m[1]); n <= Number(m[2]); n += 1) covered.push(n);
  }
  if (scenes.length && JSON.stringify([...covered].sort((a, b) => a - b)) !== JSON.stringify(scenes)) E.push(`3_Production_Bible.md \xA713: chapter scene ranges must cover scenes 1\u2013${scenes.length} exactly once each`);
  const scriptLines = splitLines(txt["4_Script.txt"]);
  const slugs = scriptLines.map((l) => l.trim()).filter((l) => SLUG.test(l));
  for (const l of scriptLines) if (l.length > 90 && SLUG.test(l.trim())) E.push(`4_Script.txt: slugline longer than 90 characters: '${l.slice(0, 50)}\u2026'`);
  if (txt["4_Script.txt"] && scenes.length) {
    if (slugs.length !== scenes.length) E.push(`4_Script.txt has ${slugs.length} sluglines but 5_Shots.md has ${scenes.length} scenes \u2014 one slugline per scene`);
    else scenes.forEach((n, i) => {
      if (slugs[i].toUpperCase() !== sceneSlug.get(n).toUpperCase()) E.push(`4_Script.txt: slugline ${n} '${slugs[i]}' does not match scene ${n}'s sceneSlugline '${sceneSlug.get(n)}'`);
    });
  }
  checkStructure(brief, bible, shots, E, W, ctx);
  checkAppQa(brief, chars, shots, speakersByScene, W);
  if (ctx.cameraGrammar) checkCameraGrammar(shots, W);
  checkYoutube(files.youtube === void 0 ? void 0 : files.youtube.replace(/\r\n?/g, "\n"), brief, bible, shots, sceneSecs, E, W, ctx.youtubeLimits);
  return { errors: E, warnings: W, shots: shots.length, scenes: scenes.length };
};

// src/scriptgen/kit/checkCli.ts
var PROJECT_FILE_NAMES = [
  ["brief", "1_Brief.md"],
  ["research", "2_Research.md"],
  ["bible", "3_Production_Bible.md"],
  ["script", "4_Script.txt"],
  ["shots", "5_Shots.md"],
  ["youtube", "Extras/YouTube_Metadata.md"]
];
var runCheck = (folder, contextPath) => {
  if (!folder || !existsSync(folder)) return { exitCode: 2, lines: [`The project folder was not found: ${folder || "(none given)"}`, "Usage: node check.mjs <project folder>"] };
  if (!existsSync(contextPath)) return { exitCode: 2, lines: [`library.json was not found next to the checker (${contextPath}). Write the kit again from the app.`] };
  let context;
  try {
    context = JSON.parse(readFileSync(contextPath, "utf8"));
  } catch {
    return { exitCode: 2, lines: ["library.json could not be read. Write the kit again from the app."] };
  }
  const files = {};
  for (const [key, name] of PROJECT_FILE_NAMES) {
    const path = join(folder, name);
    if (existsSync(path)) files[key] = readFileSync(path, "utf8");
  }
  const result = checkProject(files, context);
  const lines = [`Checked ${folder}`, `${result.errors.length} error${result.errors.length === 1 ? "" : "s"}, ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}; ${result.scenes} scenes, ${result.shots} shots.`];
  for (const error of result.errors) lines.push(`ERROR   ${error}`);
  for (const warning of result.warnings) lines.push(`warning ${warning}`);
  lines.push(result.errors.length ? "Fix the errors, then check again. The app refuses to import a project with errors." : "No errors: the project can be imported.");
  return { exitCode: result.errors.length ? 1 : 0, lines };
};
var isMain = typeof process !== "undefined" && process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const result = runCheck(process.argv[2] ? resolve(process.argv[2]) : "", join(dirname(fileURLToPath(import.meta.url)), "library.json"));
  for (const line of result.lines) console.log(line);
  process.exit(result.exitCode);
}
export {
  PROJECT_FILE_NAMES,
  runCheck
};
