"use strict";

const NASA_API_KEY = "DEMO_KEY";
const APOD_URL = "https://api.nasa.gov/planetary/apod";
const LAUNCHES_URL =
  "https://lldev.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&hide_recent_previous=true";
const PLANETS_URL =
  "https://solar-system-opendata-proxy.vercel.app/api/planets";
const IMAGE_FOLDER = "./assets/images/";
const NOT_AVAILABLE = "Not available";
const AU_IN_KILOMETERS = 149597870.7;
const EARTH_MASS = 5.9722e24;
const PLANET_ORDER = [
  "mercury", "venus", "earth", "mars",
  "jupiter", "saturn", "uranus", "neptune",
];
const PLANET_COLORS = {
  mercury: "#eab308",
  venus: "#f97316",
  earth: "#3b82f6",
  mars: "#ef4444",
  jupiter: "#fb923c",
  saturn: "#facc15",
  uranus: "#06b6d4",
  neptune: "#2563eb",
};

let planets = [];
let selectedPlanetId = "";
let apodRequestNumber = 0;
let currentApodUrl = "";
let favoriteLaunches = [];
let favoritePlanets = [];
let launchReminders = [];

function getElement(id) {
  return document.getElementById(id);
}

function setText(element, value) {
  if (!element) {
    return;
  }
  if (value === undefined || value === null || value === "") {
    element.textContent = NOT_AVAILABLE;
  } else {
    element.textContent = value;
  }
}

function getNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return isNaN(number) ? null : number;
}

function numberWithUnit(value, decimalPlaces, unit) {
  const formatted = formatNumber(value, decimalPlaces);
  return formatted === NOT_AVAILABLE ? NOT_AVAILABLE : formatted + " " + unit;
}

function escapeHtml(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeImageUrl(value, fallback) {
  if (value) {
    try {
      if (new URL(value, document.baseURI).protocol === "https:") {
        return value;
      }
    } catch (error) {
      return fallback;
    }
  }
  return fallback;
}

function setImageFallbacks(container) {
  const images = container.querySelectorAll("img[data-fallback]");
  for (let i = 0; i < images.length; i += 1) {
    images[i].addEventListener("error", function () {
      const fallback = images[i].dataset.fallback;
      if (fallback && images[i].src !== new URL(fallback, document.baseURI).href) {
        images[i].src = fallback;
      } else {
        images[i].hidden = true;
      }
    });
  }
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Request failed: " + response.status);
  }
  return await response.json();
}

function getToday() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function formatApodDate(date) {
  const dateObject = new Date(date + "T00:00:00");
  if (isNaN(dateObject.getTime())) {
    return date || "Choose a date";
  }
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(dateObject);
}

function updateApodDateLabel(date) {
  const readableDate = formatApodDate(date);
  setText(
    getElement("apod-date"),
    "Astronomy Picture of the Day - " + readableDate,
  );

  const wrapper = document.querySelector(".date-input-wrapper");
  if (wrapper && date) {
    const dateObject = new Date(date + "T00:00:00");
    if (!isNaN(dateObject.getTime())) {
      wrapper.dataset.date = new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(dateObject);
    }
    const label = wrapper.querySelector("span");
    if (label) {
      label.textContent = readableDate;
    }
  }
}

function updateApodDetailDate(date) {
  const dateElement = getElement("apod-date-detail");
  const icon = dateElement.querySelector("i");
  if (icon) {
    dateElement.replaceChildren(icon, document.createTextNode(date));
  } else {
    setText(dateElement, date);
  }
}

function showApodError(message) {
  let error = getElement("apod-error");
  if (!error) {
    error = document.createElement("p");
    error.id = "apod-error";
    error.className = "text-center text-slate-300 px-4";
    error.setAttribute("role", "alert");
    getElement("apod-image-container").appendChild(error);
  }
  error.textContent = message;
  error.hidden = false;
}

function getYouTubeEmbedUrl(url) {
  try {
    const videoUrl = new URL(url);
    let videoId = "";
    if (videoUrl.hostname === "youtu.be") {
      videoId = videoUrl.pathname.substring(1);
    } else if (
      videoUrl.hostname === "youtube.com" ||
      videoUrl.hostname.endsWith(".youtube.com")
    ) {
      videoId = videoUrl.searchParams.get("v") || "";
      if (!videoId) {
        const pathParts = videoUrl.pathname.split("/");
        videoId = pathParts[pathParts.length - 1];
      }
    }
    if (videoId) {
      return "https://www.youtube-nocookie.com/embed/" +
        encodeURIComponent(videoId);
    }
  } catch (error) {
    return "";
  }
  return "";
}

function showApodMedia(data) {
  const image = getElement("apod-image");
  const container = getElement("apod-image-container");
  const oldVideo = getElement("apod-video");
  const mediaUrl = data.hdurl || data.url;

  if (!safeImageUrl(mediaUrl, "")) {
    throw new Error("NASA did not provide a valid media URL.");
  }
  currentApodUrl = mediaUrl;
  if (oldVideo) {
    oldVideo.remove();
  }

  if (data.media_type === "video") {
    image.hidden = true;
    const isVideoFile = /\.(mp4|webm|ogg)(\?|#|$)/i.test(data.url);
    if (isVideoFile) {
      const video = document.createElement("video");
      video.id = "apod-video";
      video.className = "w-full h-full";
      video.src = data.url;
      video.controls = true;
      video.setAttribute("playsinline", "");
      container.appendChild(video);
    } else {
      const frame = document.createElement("iframe");
      frame.id = "apod-video";
      frame.className = "w-full h-full";
      frame.src = getYouTubeEmbedUrl(data.url) || data.url;
      frame.title = data.title || "Astronomy Picture of the Day video";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      container.appendChild(frame);
    }
  } else {
    image.hidden = false;
    image.alt = data.title
      ? "Astronomy Picture of the Day: " + data.title
      : "Astronomy Picture of the Day";
    image.onerror = function () {
      image.onerror = null;
      image.src = IMAGE_FOLDER + "placeholder.webp";
    };
    image.src = mediaUrl;
  }
}

async function loadApod(date) {
  if (!date) {
    showApodError("Choose a date to load its Astronomy Picture of the Day.");
    return;
  }
  if (date > getToday()) {
    showApodError("The Astronomy Picture of the Day is not available in the future.");
    return;
  }

  apodRequestNumber += 1;
  const requestNumber = apodRequestNumber;
  const url =
    APOD_URL +
    "?api_key=" + encodeURIComponent(NASA_API_KEY) +
    "&date=" + encodeURIComponent(date);

  currentApodUrl = "";
  const existingError = getElement("apod-error");
  if (existingError) {
    existingError.hidden = true;
  }
  getElement("apod-loading").classList.remove("hidden");
  getElement("apod-image").hidden = true;
  getElement("load-date-btn").disabled = true;
  getElement("apod-date-input").value = date;
  getElement("apod-copyright").hidden = true;
  setText(getElement("apod-title"), "Loading astronomy data...");
  updateApodDetailDate(date);
  setText(getElement("apod-date-info"), date);
  setText(getElement("apod-explanation"), "Fetching NASA's Astronomy Picture of the Day...");
  setText(getElement("apod-media-type"), "Loading...");
  updateApodDateLabel(date);

  const oldVideo = getElement("apod-video");
  if (oldVideo) {
    oldVideo.hidden = true;
  }

  try {
    const data = await fetchJson(url);
    if (requestNumber !== apodRequestNumber) {
      return;
    }
    showApodMedia(data);
    setText(getElement("apod-title"), data.title);
    updateApodDetailDate(data.date || date);
    setText(getElement("apod-date-info"), data.date || date);
    setText(getElement("apod-explanation"), data.explanation);

    const copyright = getElement("apod-copyright");
    copyright.hidden = !data.copyright;
    if (data.copyright) {
      setText(copyright, "© " + data.copyright);
    }
    setText(
      getElement("apod-media-type"),
      data.media_type === "video" ? "Video" : "Image",
    );
    getElement("apod-date-input").value = data.date || date;
    updateApodDateLabel(data.date || date);
  } catch (error) {
    if (requestNumber !== apodRequestNumber) {
      return;
    }
    console.error("Unable to load NASA APOD:", error);
    getElement("apod-image").hidden = true;
    showApodError(
      "Astronomy Picture of the Day could not be loaded. Please try again later.",
    );
    setText(getElement("apod-title"), "Image unavailable");
    updateApodDetailDate(date);
    setText(getElement("apod-date-info"), date);
    setText(getElement("apod-media-type"), "Unavailable");
    getElement("apod-copyright").hidden = true;
    setText(
      getElement("apod-explanation"),
      "NASA APOD is temporarily unavailable. Please try again later.",
    );
  } finally {
    if (requestNumber === apodRequestNumber) {
      getElement("apod-loading").classList.add("hidden");
      getElement("load-date-btn").disabled = false;
    }
  }
}

function initializeApod() {
  const input = getElement("apod-date-input");
  const today = getToday();
  input.min = "1995-06-16";
  input.max = today;
  input.value = today;
  updateApodDateLabel(today);

  getElement("load-date-btn").addEventListener("click", function () {
    loadApod(input.value);
  });
  input.addEventListener("change", function () {
    updateApodDateLabel(input.value);
  });
  getElement("today-apod-btn").addEventListener("click", function () {
    input.value = today;
    updateApodDateLabel(today);
    loadApod(today);
  });
  getElement("apod-image-container")
    .querySelector("button")
    .addEventListener("click", function () {
      if (safeImageUrl(currentApodUrl, "")) {
        window.open(currentApodUrl, "_blank", "noopener,noreferrer");
      }
    });
  loadApod(today);
}

function formatLaunchDate(value) {
  if (!value) {
    return { date: NOT_AVAILABLE, time: NOT_AVAILABLE };
  }
  const date = new Date(value);
  if (isNaN(date.getTime())) {
    return { date: NOT_AVAILABLE, time: NOT_AVAILABLE };
  }
  return {
    date: new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(date),
    time: new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    }).format(date),
  };
}

function getLaunchName(launch) {
  if (launch.mission && launch.mission.name) {
    return launch.mission.name;
  }
  return launch.name || NOT_AVAILABLE;
}

function getLaunchProvider(launch) {
  if (launch.launch_service_provider) {
    return launch.launch_service_provider.name || NOT_AVAILABLE;
  }
  return NOT_AVAILABLE;
}

function getRocketName(launch) {
  if (
    launch.rocket &&
    launch.rocket.configuration &&
    launch.rocket.configuration.full_name
  ) {
    return launch.rocket.configuration.full_name;
  }
  if (
    launch.rocket &&
    launch.rocket.configuration &&
    launch.rocket.configuration.name
  ) {
    return launch.rocket.configuration.name;
  }
  return NOT_AVAILABLE;
}

function getLaunchLocation(launch) {
  const locationParts = [];
  if (launch.pad && launch.pad.name) {
    locationParts.push(launch.pad.name);
  }
  if (launch.pad && launch.pad.location && launch.pad.location.name) {
    locationParts.push(launch.pad.location.name);
  }
  return locationParts.length ? locationParts.join(", ") : NOT_AVAILABLE;
}

function getLaunchCountry(launch) {
  const location = launch.pad && launch.pad.location;
  if (location && typeof location.country === "string") {
    return location.country;
  }
  if (location && location.country && location.country.name) {
    return location.country.name;
  }
  if (location && location.country && location.country.alpha_3_code) {
    return location.country.alpha_3_code;
  }
  if (launch.pad && launch.pad.country_code) {
    return launch.pad.country_code;
  }
  return NOT_AVAILABLE;
}

function getLaunchImage(launch) {
  if (launch.mission && launch.mission.image) {
    if (typeof launch.mission.image === "string") {
      return launch.mission.image;
    }
    return (
      launch.mission.image.thumbnail_url ||
      launch.mission.image.image_url ||
      ""
    );
  }
  if (launch.launch_service_provider && launch.launch_service_provider.logo) {
    return (
      launch.launch_service_provider.logo.thumbnail_url ||
      launch.launch_service_provider.logo.image_url ||
      ""
    );
  }
  if (launch.image) {
    return launch.image.thumbnail_url || launch.image.image_url || "";
  }
  return "";
}

function getLaunchStatus(launch) {
  if (launch.status && launch.status.name) {
    return launch.status.name;
  }
  if (launch.status && launch.status.abbrev) {
    return launch.status.abbrev;
  }
  return "Status unavailable";
}

function getStatusColor(launch) {
  const status = getLaunchStatus(launch).toLowerCase();
  if (status.indexOf("go") !== -1 || status.indexOf("success") !== -1) {
    return "bg-green-500/90";
  }
  if (status.indexOf("tbd") !== -1 || status.indexOf("unknown") !== -1) {
    return "bg-blue-500/90";
  }
  return "bg-yellow-500/90";
}

function makeLaunchCard(launch) {
  const dateValue = launch.net || launch.window_start || launch.window_end;
  const dateParts = formatLaunchDate(dateValue);
  const imageUrl = safeImageUrl(
    getLaunchImage(launch),
    IMAGE_FOLDER + "launch-placeholder.png",
  );
  const fallback = IMAGE_FOLDER + "launch-placeholder.png";

  return `
    <article class="bg-slate-800/50 border border-slate-700 rounded-2xl overflow-hidden hover:border-blue-500/30 transition-all group">
      <div class="relative h-48 bg-slate-900/50 flex items-center justify-center">
        <img class="w-full h-full object-cover" src="${escapeHtml(imageUrl)}" data-fallback="${fallback}" alt="${escapeHtml(getLaunchName(launch))} launch">
        <div class="absolute top-3 right-3">
          <span class="px-3 py-1 ${getStatusColor(launch)} text-white backdrop-blur-sm rounded-full text-xs font-semibold">${escapeHtml(getLaunchStatus(launch))}</span>
        </div>
      </div>
      <div class="p-5">
        <div class="mb-3">
          <h4 class="font-bold text-lg mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">${escapeHtml(getLaunchName(launch))}</h4>
          <p class="text-sm text-slate-400 flex items-center gap-2"><i class="fas fa-building text-xs"></i>${escapeHtml(getLaunchProvider(launch))}</p>
        </div>
        <div class="space-y-2 mb-4">
          <div class="flex items-center gap-2 text-sm"><i class="fas fa-calendar text-slate-500 w-4"></i><span class="text-slate-300">${escapeHtml(dateParts.date)}</span></div>
          <div class="flex items-center gap-2 text-sm"><i class="fas fa-clock text-slate-500 w-4"></i><span class="text-slate-300">${escapeHtml(dateParts.time)}</span></div>
          <div class="flex items-center gap-2 text-sm"><i class="fas fa-rocket text-slate-500 w-4"></i><span class="text-slate-300">${escapeHtml(getRocketName(launch))}</span></div>
          <div class="flex items-center gap-2 text-sm"><i class="fas fa-map-marker-alt text-slate-500 w-4"></i><span class="text-slate-300 line-clamp-1">${escapeHtml(getLaunchLocation(launch))}</span></div>
        </div>
        <div class="flex items-center gap-2 pt-4 border-t border-slate-700">
          <button type="button" class="launch-details-button flex-1 px-4 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors text-sm font-semibold">Details</button>
          <button type="button" class="launch-favorite-button px-3 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors" aria-label="Save launch to favorites" aria-pressed="false"><i class="far fa-heart"></i></button>
        </div>
      </div>
    </article>`;
}

function makeFeaturedLaunch(launch) {
  const dateValue = launch.net || launch.window_start || launch.window_end;
  const dateParts = formatLaunchDate(dateValue);
  const launchTimestamp = dateValue ? new Date(dateValue).getTime() : NaN;
  let daysUntil = NOT_AVAILABLE;
  if (!isNaN(launchTimestamp)) {
    daysUntil = String(
      Math.max(0, Math.ceil((launchTimestamp - Date.now()) / 86400000)),
    );
  }

  const imageUrl = safeImageUrl(
    getLaunchImage(launch),
    IMAGE_FOLDER + "launch-placeholder.png",
  );
  const description =
    launch.mission && launch.mission.description
      ? launch.mission.description
      : "Mission description is not available.";

  return `
    <div class="relative bg-slate-800/30 border border-slate-700 rounded-3xl overflow-hidden group hover:border-blue-500/50 transition-all">
      <div class="absolute inset-0 bg-linear-to-r from-blue-500/10 via-purple-500/10 to-pink-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
      <div class="relative grid grid-cols-1 lg:grid-cols-2 gap-6 p-8">
        <div class="flex flex-col justify-between">
          <div>
            <div class="flex items-center gap-3 mb-4">
              <span class="px-4 py-1.5 bg-blue-500/20 text-blue-400 rounded-full text-sm font-semibold flex items-center gap-2"><i class="fas fa-star"></i>Featured Launch</span>
              <span class="px-4 py-1.5 ${getStatusColor(launch)} text-white rounded-full text-sm font-semibold">${escapeHtml(getLaunchStatus(launch))}</span>
            </div>
            <h3 class="text-3xl font-bold mb-3 leading-tight">${escapeHtml(getLaunchName(launch))}</h3>
            <div class="flex flex-col xl:flex-row xl:items-center gap-4 mb-6 text-slate-400">
              <div class="flex items-center gap-2"><i class="fas fa-building"></i><span>${escapeHtml(getLaunchProvider(launch))}</span></div>
              <div class="flex items-center gap-2"><i class="fas fa-rocket"></i><span>${escapeHtml(getRocketName(launch))}</span></div>
            </div>
            <div class="inline-flex items-center gap-3 px-6 py-3 bg-linear-to-r from-blue-500/20 to-purple-500/20 rounded-xl mb-6">
              <i class="fas fa-clock text-2xl text-blue-400"></i>
              <div><p class="text-2xl font-bold text-blue-400">${daysUntil}</p><p class="text-xs text-slate-400">Days Until Launch</p></div>
            </div>
            <div class="grid xl:grid-cols-2 gap-4 mb-6">
              ${featuredInfo("fas fa-calendar", "Launch Date", dateParts.date)}
              ${featuredInfo("fas fa-clock", "Launch Time", dateParts.time)}
              ${featuredInfo("fas fa-map-marker-alt", "Location", getLaunchLocation(launch))}
              ${featuredInfo("fas fa-globe", "Country", getLaunchCountry(launch))}
            </div>
            <p class="text-slate-300 leading-relaxed mb-6">${escapeHtml(description)}</p>
          </div>
          <div class="flex flex-col md:flex-row gap-3">
            <button type="button" class="featured-details-button flex-1 self-start md:self-center px-6 py-3 bg-blue-500 rounded-xl hover:bg-blue-600 transition-colors font-semibold flex items-center justify-center gap-2"><i class="fas fa-info-circle"></i>View Full Details</button>
            <div class="icons self-end md:self-center flex gap-2">
              <button type="button" class="featured-favorite-button px-4 py-3 bg-slate-700 rounded-xl hover:bg-slate-600 transition-colors" aria-label="Save launch to favorites" aria-pressed="false"><i class="far fa-heart"></i></button>
              <button type="button" class="launch-reminder-button px-4 py-3 bg-slate-700 rounded-xl hover:bg-slate-600 transition-colors" aria-label="Set launch reminder" aria-pressed="false"><i class="fas fa-bell"></i></button>
            </div>
          </div>
        </div>
        <div class="relative">
          <div class="relative h-full min-h-[400px] rounded-2xl overflow-hidden bg-slate-900/50">
            <img class="w-full h-full min-h-[400px] object-cover" src="${escapeHtml(imageUrl)}" data-fallback="${IMAGE_FOLDER}launch-placeholder.png" alt="${escapeHtml(getLaunchName(launch))} launch vehicle">
            <div class="absolute inset-0 bg-linear-to-t from-slate-900 via-transparent to-transparent"></div>
          </div>
        </div>
      </div>
    </div>`;
}

function featuredInfo(icon, label, value) {
  return `
    <div class="bg-slate-900/50 rounded-xl p-4">
      <p class="text-xs text-slate-400 mb-1 flex items-center gap-2"><i class="${icon}"></i>${label}</p>
      <p class="font-semibold">${escapeHtml(value)}</p>
    </div>`;
}

function updateFavoriteButton(button, isFavorite, name) {
  const icon = button.querySelector("i");
  button.classList.toggle("text-blue-400", isFavorite);
  button.setAttribute("aria-pressed", String(isFavorite));
  if (isFavorite) {
    button.setAttribute("aria-label", "Remove " + name + " from favorites");
    if (icon) {
      icon.classList.remove("far");
      icon.classList.add("fas");
    }
  } else {
    button.setAttribute("aria-label", "Save " + name + " to favorites");
    if (icon) {
      icon.classList.remove("fas");
      icon.classList.add("far");
    }
  }
}

function toggleListItem(list, item) {
  const index = list.indexOf(item);
  if (index === -1) {
    list.push(item);
  } else {
    list.splice(index, 1);
  }
}

function setupLaunchButtons(container, launch, launchId) {
  const detailsButtons = container.querySelectorAll(
    ".launch-details-button, .featured-details-button",
  );
  for (let i = 0; i < detailsButtons.length; i += 1) {
    detailsButtons[i].addEventListener("click", function () {
      if (safeImageUrl(launch.url, "")) {
        window.open(launch.url, "_blank", "noopener,noreferrer");
      }
    });
  }

  const favoriteButtons = container.querySelectorAll(
    ".launch-favorite-button, .featured-favorite-button",
  );
  for (let i = 0; i < favoriteButtons.length; i += 1) {
    const button = favoriteButtons[i];
    updateFavoriteButton(
      button,
      favoriteLaunches.indexOf(launchId) !== -1,
      "launch",
    );
    button.addEventListener("click", function () {
      toggleListItem(favoriteLaunches, launchId);
      updateFavoriteButton(
        button,
        favoriteLaunches.indexOf(launchId) !== -1,
        "launch",
      );
    });
  }

  const reminderButton = container.querySelector(".launch-reminder-button");
  if (reminderButton) {
    reminderButton.setAttribute(
      "aria-pressed",
      String(launchReminders.indexOf(launchId) !== -1),
    );
    reminderButton.addEventListener("click", function () {
      toggleListItem(launchReminders, launchId);
      const reminderEnabled = launchReminders.indexOf(launchId) !== -1;
      reminderButton.classList.toggle("text-blue-400", reminderEnabled);
      reminderButton.setAttribute("aria-pressed", String(reminderEnabled));
      if (reminderEnabled) {
        reminderButton.setAttribute("aria-label", "Launch reminder enabled");
      } else {
        reminderButton.setAttribute("aria-label", "Set launch reminder");
      }
    });
  }
}

function setLaunchCount(count) {
  setText(getElement("launches-count"), count + " Launches");
  setText(getElement("launches-count-mobile"), String(count));
}

function showMessage(container, message, isError) {
  container.textContent = message;
  container.setAttribute("role", isError ? "alert" : "status");
  container.classList.add("text-center", "text-slate-400");
  if (isError) {
    container.classList.add("text-red-300");
  }
}

async function loadLaunches() {
  const grid = getElement("launches-grid");
  const featured = getElement("featured-launch");
  showMessage(grid, "Loading upcoming launches...", false);
  showMessage(featured, "Loading featured launch...", false);

  try {
    const data = await fetchJson(LAUNCHES_URL);
    const results = Array.isArray(data.results) ? data.results : [];
    const upcomingLaunches = [];

    for (let i = 0; i < results.length; i += 1) {
      const date = results[i].net || results[i].window_start;
      const time = date ? new Date(date).getTime() : NaN;
      if (!isNaN(time) && time >= Date.now()) {
        upcomingLaunches.push(results[i]);
      }
    }

    grid.removeAttribute("role");
    featured.removeAttribute("role");
    grid.classList.remove("text-center", "text-slate-400", "text-red-300");
    featured.classList.remove("text-center", "text-slate-400", "text-red-300");

    if (upcomingLaunches.length === 0) {
      showMessage(grid, "There are no upcoming launches available right now.", false);
      showMessage(featured, "No upcoming launch is available to feature.", false);
      setLaunchCount(0);
      return;
    }

    const featuredLaunch = upcomingLaunches[0];
    const featuredId = featuredLaunch.id || featuredLaunch.url || featuredLaunch.name;
    featured.innerHTML = makeFeaturedLaunch(featuredLaunch);
    setupLaunchButtons(featured, featuredLaunch, featuredId);
    setImageFallbacks(featured);

    let launchCards = "";
    for (let i = 0; i < upcomingLaunches.length; i += 1) {
      launchCards += makeLaunchCard(upcomingLaunches[i]);
    }
    grid.innerHTML = launchCards;

    const cards = grid.querySelectorAll("article");
    for (let i = 0; i < cards.length; i += 1) {
      const launch = upcomingLaunches[i];
      const launchId = launch.id || launch.url || launch.name;
      setupLaunchButtons(cards[i], launch, launchId);
    }
    setImageFallbacks(grid);
    setLaunchCount(upcomingLaunches.length);
  } catch (error) {
    console.error("Unable to load upcoming launches:", error);
    showMessage(
      grid,
      "Upcoming launches could not be loaded. Please try again later.",
      true,
    );
    showMessage(featured, "Featured launch information is unavailable.", true);
    setLaunchCount(0);
  }
}

function getPlanetId(planet) {
  if (planet.englishName) {
    return planet.englishName.toLowerCase();
  }
  if (planet.name) {
    return planet.name.toLowerCase();
  }
  return String(planet.id || "").toLowerCase();
}

function getPlanetName(planet) {
  return planet.englishName || planet.name || NOT_AVAILABLE;
}

function formatNumber(value, decimalPlaces) {
  const number = getNumber(value);
  if (number === null) {
    return NOT_AVAILABLE;
  }
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: decimalPlaces,
  }).format(number);
}

function distanceInMillionKm(value) {
  const distance = getNumber(value);
  if (distance === null) {
    return NOT_AVAILABLE;
  }
  return formatNumber(distance / 1000000, 1) + "M km";
}

function massInKg(planet) {
  if (!planet.mass) {
    return null;
  }
  const value = getNumber(planet.mass.massValue);
  if (value === null) {
    return null;
  }
  const exponent = getNumber(planet.mass.massExponent);
  return value * Math.pow(10, exponent === null ? 0 : exponent);
}

function scientificNumber(value, unit) {
  if (value === null || !isFinite(value)) {
    return NOT_AVAILABLE;
  }
  const parts = Number(value).toExponential(2).split("e");
  let exponent = parts[1];
  if (exponent.charAt(0) === "+") {
    exponent = exponent.substring(1);
  }
  return parts[0] + " × 10" + exponentToSuperscript(exponent) + " " + unit;
}

function exponentToSuperscript(exponent) {
  const normal = "0123456789-";
  const superscript = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻";
  let result = "";
  for (let i = 0; i < exponent.length; i += 1) {
    const index = normal.indexOf(exponent[i]);
    result += index === -1 ? exponent[i] : superscript[index];
  }
  return result;
}

function orbitalPeriod(planet) {
  const days = getNumber(planet.sideralOrbit);
  if (days === null) {
    return NOT_AVAILABLE;
  }
  if (days >= 365.25 * 1.5) {
    return formatNumber(days / 365.25, 1) + " years";
  }
  return formatNumber(days, 1) + " days";
}

function rotationPeriod(planet) {
  const hours = getNumber(planet.sideralRotation);
  if (hours === null) {
    return NOT_AVAILABLE;
  }

  let period;
  if (Math.abs(hours) >= 24) {
    period = formatNumber(Math.abs(hours) / 24, 1) + " days";
  } else {
    period = formatNumber(Math.abs(hours), 1) + " hours";
  }
  return hours < 0 ? period + " (retrograde)" : period;
}

function planetCardHtml(planet) {
  const id = getPlanetId(planet);
  const color = PLANET_COLORS[id] || "#3b82f6";
  const image = safeImageUrl(planet.image, IMAGE_FOLDER + id + ".png");

  return `
    <button type="button" class="planet-card bg-slate-800/50 border border-slate-700 rounded-2xl p-4 transition-all cursor-pointer group text-white" data-planet-id="${escapeHtml(id)}" style="--planet-color:${color}" aria-label="View ${escapeHtml(getPlanetName(planet))} details" aria-pressed="false">
      <div class="relative mb-3 h-24 flex items-center justify-center">
        <img class="w-20 h-20 object-contain group-hover:scale-110 transition-transform" src="${escapeHtml(image)}" data-fallback="${escapeHtml(IMAGE_FOLDER + id + ".png")}" alt="${escapeHtml(getPlanetName(planet))}">
      </div>
      <h4 class="font-semibold text-center text-sm">${escapeHtml(getPlanetName(planet))}</h4>
      <p class="text-xs text-slate-400 text-center">${escapeHtml(planetDistanceAu(planet))}</p>
    </button>`;
}

function planetDistanceAu(planet) {
  const distance = getNumber(planet.semimajorAxis);
  if (distance === null) {
    return NOT_AVAILABLE;
  }
  return formatNumber(distance / AU_IN_KILOMETERS, 2) + " AU";
}

function comparisonRowHtml(planet) {
  const id = getPlanetId(planet);
  const color = PLANET_COLORS[id] || "#3b82f6";
  const semimajorAxis = getNumber(planet.semimajorAxis);
  const radius = getNumber(planet.meanRadius);
  const mass = massInKg(planet);
  const distance = semimajorAxis === null
    ? NOT_AVAILABLE
    : formatNumber(semimajorAxis / AU_IN_KILOMETERS, 2);
  const diameter = radius === null ? NOT_AVAILABLE : formatNumber(radius * 2, 0);
  const massRatio = mass === null ? NOT_AVAILABLE : formatNumber(mass / EARTH_MASS, 3);
  const moons = Array.isArray(planet.moons)
    ? String(planet.moons.length)
    : NOT_AVAILABLE;

  return `
    <tr class="hover:bg-slate-800/30 transition-colors">
      <td class="px-4 md:px-6 py-3 md:py-4 sticky left-0 bg-slate-800 z-10">
        <div class="flex items-center space-x-2 md:space-x-3">
          <div class="w-6 h-6 md:w-8 md:h-8 rounded-full flex-shrink-0" style="background-color:${color}"></div>
          <span class="font-semibold text-sm md:text-base whitespace-nowrap">${escapeHtml(getPlanetName(planet))}</span>
        </div>
      </td>
      <td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${distance}</td>
      <td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${diameter}</td>
      <td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${massRatio}</td>
      <td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${escapeHtml(orbitalPeriod(planet))}</td>
      <td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${moons}</td>
      <td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${escapeHtml(planet.type || planet.bodyType || NOT_AVAILABLE)}</td>
    </tr>`;
}

function findPlanet(id) {
  for (let i = 0; i < planets.length; i += 1) {
    if (getPlanetId(planets[i]) === id) {
      return planets[i];
    }
  }
  return null;
}

function setPlanetText(id, value) {
  setText(getElement(id), value);
}

function updatePlanetFacts(description) {
  const facts = getElement("planet-facts");
  facts.replaceChildren();
  if (!description) {
    facts.innerHTML =
      '<li class="text-slate-400">No facts are available.</li>';
    return;
  }

  const sentences = description.split(". ");
  let count = 0;
  for (let i = 0; i < sentences.length && count < 4; i += 1) {
    let sentence = sentences[i].trim();
    if (!sentence) {
      continue;
    }
    if (sentence.charAt(sentence.length - 1) !== ".") {
      sentence += ".";
    }
    facts.innerHTML +=
      '<li class="flex items-start"><i class="fas fa-check text-green-400 mt-1 mr-2"></i><span class="text-slate-300">' +
      escapeHtml(sentence) +
      "</span></li>";
    count += 1;
  }
}

function updatePlanetDetails(planet) {
  const id = getPlanetId(planet);
  const image = getElement("planet-detail-image");
  image.alt = getPlanetName(planet);
  image.src = safeImageUrl(planet.image, IMAGE_FOLDER + id + ".png");
  image.onerror = function () {
    image.onerror = null;
    image.src = IMAGE_FOLDER + id + ".png";
  };

  setPlanetText("planet-detail-name", getPlanetName(planet));
  setPlanetText("planet-detail-description", planet.description);
  setPlanetText("planet-distance", distanceInMillionKm(planet.semimajorAxis));
  setPlanetText("planet-radius", numberWithUnit(planet.meanRadius, 0, "km"));
  setPlanetText("planet-mass", scientificNumber(massInKg(planet), "kg"));
  setPlanetText("planet-density", numberWithUnit(planet.density, 2, "g/cm³"));
  setPlanetText("planet-orbital-period", orbitalPeriod(planet));
  setPlanetText("planet-rotation", rotationPeriod(planet));
  setPlanetText(
    "planet-moons",
    Array.isArray(planet.moons) ? String(planet.moons.length) : NOT_AVAILABLE,
  );
  setPlanetText("planet-gravity", numberWithUnit(planet.gravity, 2, "m/s²"));
  setPlanetText("planet-discoverer", planet.discoveredBy);
  setPlanetText("planet-discovery-date", planet.discoveryDate);
  setPlanetText("planet-body-type", planet.bodyType);

  let volume = null;
  if (planet.vol && planet.vol.volValue !== null) {
    volume = Number(planet.vol.volValue) *
      Math.pow(10, Number(planet.vol.volExponent || 0));
  }
  setPlanetText("planet-volume", scientificNumber(volume, "km³"));
  updatePlanetFacts(planet.description);
  setPlanetText("planet-perihelion", distanceInMillionKm(planet.perihelion));
  setPlanetText("planet-aphelion", distanceInMillionKm(planet.aphelion));
  setPlanetText(
    "planet-eccentricity",
    formatNumber(planet.eccentricity, 4),
  );
  setPlanetText("planet-inclination", numberWithUnit(planet.inclination, 3, "°"));
  setPlanetText("planet-axial-tilt", numberWithUnit(planet.axialTilt, 2, "°"));
  setPlanetText("planet-temp", numberWithUnit(planet.avgTemp, 0, "K"));
  const escapeVelocity = getNumber(planet.escape);
  setPlanetText(
    "planet-escape",
    escapeVelocity === null
      ? NOT_AVAILABLE
      : numberWithUnit(escapeVelocity / 1000, 2, "km/s"),
  );

  selectedPlanetId = id;
  updatePlanetSelection(id);
  updatePlanetFavoriteButton();
}

function updatePlanetSelection(id) {
  const cards = document.querySelectorAll(".planet-card[data-planet-id]");
  for (let i = 0; i < cards.length; i += 1) {
    const selected = cards[i].dataset.planetId === id;
    cards[i].setAttribute("aria-pressed", String(selected));
    cards[i].style.borderColor = selected
      ? PLANET_COLORS[id] || "#3b82f6"
      : "#334155";
  }
}

function updatePlanetFavoriteButton() {
  const button = document.querySelector("#planet-detail-name + button");
  if (button) {
    updateFavoriteButton(
      button,
      favoritePlanets.indexOf(selectedPlanetId) !== -1,
      "planet",
    );
  }
}

function selectPlanet(id) {
  const planet = findPlanet(id);
  if (planet) {
    updatePlanetDetails(planet);
  }
}

async function loadPlanets() {
  const grid = getElement("planets-grid");
  const comparison = getElement("planet-comparison-tbody");
  showMessage(grid, "Loading planet data...", false);
  comparison.innerHTML =
    '<tr><td class="px-4 md:px-6 py-4 text-slate-400" colspan="7">Loading planet data...</td></tr>';

  try {
    const data = await fetchJson(PLANETS_URL);
    if (!Array.isArray(data.bodies)) {
      throw new Error("Planet API response did not contain a bodies list.");
    }

    planets = [];
    for (let i = 0; i < data.bodies.length; i += 1) {
      if (data.bodies[i] && data.bodies[i].isPlanet) {
        planets.push(data.bodies[i]);
      }
    }
    if (planets.length === 0) {
      throw new Error("Planet API did not return any planet records.");
    }

    planets.sort(function (first, second) {
      return PLANET_ORDER.indexOf(getPlanetId(first)) -
        PLANET_ORDER.indexOf(getPlanetId(second));
    });

    let cardsHtml = "";
    let rowsHtml = "";
    for (let i = 0; i < planets.length; i += 1) {
      cardsHtml += planetCardHtml(planets[i]);
      rowsHtml += comparisonRowHtml(planets[i]);
    }
    grid.innerHTML = cardsHtml;
    comparison.innerHTML = rowsHtml;
    grid.removeAttribute("role");
    grid.classList.remove("text-center", "text-slate-400", "text-red-300");
    setImageFallbacks(grid);

    const cards = grid.querySelectorAll(".planet-card");
    for (let i = 0; i < cards.length; i += 1) {
      cards[i].addEventListener("click", function () {
        selectPlanet(cards[i].dataset.planetId);
      });
    }

    if (findPlanet("earth")) {
      selectPlanet("earth");
    } else {
      selectPlanet(getPlanetId(planets[0]));
    }
  } catch (error) {
    console.error("Unable to load Solar System OpenData:", error);
    showMessage(
      grid,
      "Planet data could not be loaded. Please try again later.",
      true,
    );
    comparison.innerHTML =
      '<tr><td class="px-4 md:px-6 py-4 text-red-300" colspan="7">Planet comparison data is unavailable.</td></tr>';
    setPlanetText("planet-detail-description", "Planet information is unavailable.");
  }
}

function initializePlanetControls() {
  const favoriteButton = document.querySelector(
    "#planet-detail-name + button",
  );
  favoriteButton.type = "button";
  favoriteButton.addEventListener("click", function () {
    toggleListItem(favoritePlanets, selectedPlanetId);
    updatePlanetFavoriteButton();
  });

  const learnMoreButton = document.querySelector("#planets button.w-full");
  learnMoreButton.addEventListener("click", function () {
    const planet = findPlanet(selectedPlanetId);
    if (planet && safeImageUrl(planet.rel, "")) {
      window.open(planet.rel, "_blank", "noopener,noreferrer");
    }
  });
}

function setActiveSection(sectionId) {
  const sections = document.querySelectorAll(".app-section");
  const links = document.querySelectorAll(".nav-link[data-section]");

  for (let i = 0; i < sections.length; i += 1) {
    sections[i].classList.toggle("hidden", sections[i].id !== sectionId);
  }
  for (let i = 0; i < links.length; i += 1) {
    const active = links[i].dataset.section === sectionId;
    links[i].classList.toggle("bg-blue-500/10", active);
    links[i].classList.toggle("text-blue-400", active);
    links[i].classList.toggle("text-slate-300", !active);
    links[i].classList.toggle("hover:bg-slate-800", !active);
  }
}

function closeSidebar() {
  getElement("sidebar").classList.remove("sidebar-open");
  const overlay = document.querySelector(".sidebar-overlay");
  if (overlay) {
    overlay.hidden = true;
  }
}

function initializeNavigation() {
  const sidebar = getElement("sidebar");
  const toggleButton = getElement("sidebar-toggle");
  const links = document.querySelectorAll(".nav-link[data-section]");
  const overlay = document.createElement("div");
  overlay.className = "sidebar-overlay";
  overlay.hidden = true;
  overlay.setAttribute("aria-hidden", "true");
  document.body.appendChild(overlay);

  toggleButton.addEventListener("click", function () {
    if (sidebar.classList.contains("sidebar-open")) {
      closeSidebar();
    } else {
      sidebar.classList.add("sidebar-open");
      overlay.hidden = false;
    }
  });
  overlay.addEventListener("click", closeSidebar);

  for (let i = 0; i < links.length; i += 1) {
    links[i].addEventListener("click", function (event) {
      event.preventDefault();
      const sectionId = links[i].dataset.section;
      setActiveSection(sectionId);
      window.history.replaceState(null, "", "#" + sectionId);
      closeSidebar();
    });
  }

  const savedSection = window.location.hash.substring(1);
  if (savedSection && getElement(savedSection)) {
    setActiveSection(savedSection);
  }
}

initializeNavigation();
initializeApod();
initializePlanetControls();
loadLaunches();
loadPlanets();
