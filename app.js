const subjects = [
  { id: "ADS", name: "Advanced Data Structures", code: "20MCA105", path: "ADS/README.md", type: "THEORY" },
  { id: "ASE", name: "Advanced Software Engineering", code: "Code not supplied", path: "ASE/README.md", type: "THEORY" },
  { id: "DFCA", name: "Digital Fundamentals & Computer Architecture", code: "Code not supplied", path: "DFCA/README.md", type: "THEORY" },
  { id: "MFC", name: "Mathematical Foundations for Computing", code: "Code not supplied", path: "MFC/README.md", type: "THEORY" },
  { id: "PYTHON-PROGRAMMING-LAB", name: "Python Programming Lab", code: "Code not supplied", path: "PYTHON-PROGRAMMING-LAB/README.md", type: "PRACTICAL" },
  { id: "WEB-PROGRAMMING-LAB", name: "Web Programming Lab", code: "20MCA133", path: "WEB-PROGRAMMING-LAB/README.md", type: "PRACTICAL" },
  { id: "DATA-STRUCTURES-LAB", name: "Data Structures Lab", code: "20MCA135", path: "DATA-STRUCTURES-LAB/README.md", type: "PRACTICAL" }
];

const STORAGE_KEY = "mca-syllabus-study-progress-v1";
const list = document.querySelector("#subject-list");
const search = document.querySelector("#search");
const welcome = document.querySelector("#welcome");
const panel = document.querySelector("#syllabus");
const dashboard = document.querySelector("#tracker-dashboard");
const loading = document.querySelector("#loading");
const error = document.querySelector("#error");
const content = document.querySelector("#markdown-content");
const trackerView = document.querySelector("#tracker-view");
const source = document.querySelector("#github-file");
const trackerLink = document.querySelector("#tracker-link");

let active = "";
let cache = new Map();
let pendingLoads = new Map();
let outlines = new Map();
let savedProgress = readProgress();

function readProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedProgress));
  } catch {
    // The checklist still works for the current page if browser storage is unavailable.
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "topic";
}

function cleanLabel(value) {
  return String(value).replace(/\s+/g, " ").replace(/\s*[.:;]+$/g, "").trim();
}

function parseInlineChildren(text) {
  return String(text)
    .replace(/\s+and\s+/gi, ", ")
    .split(/[,;]+/)
    .map(part => cleanLabel(part))
    .filter(Boolean)
    .map(label => ({ label, children: [] }));
}

function parseListItem(item) {
  const nestedLists = Array.from(item.children).filter(child => child.tagName === "UL" || child.tagName === "OL");
  const directText = Array.from(item.childNodes)
    .filter(node => !(node.nodeType === Node.ELEMENT_NODE && (node.tagName === "UL" || node.tagName === "OL")))
    .map(node => node.textContent || "")
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const nestedTopics = nestedLists.flatMap(parseList);
  const firstStrong = Array.from(item.children).find(child => child.tagName === "STRONG");

  if (firstStrong && directText.startsWith(firstStrong.textContent.trim())) {
    const title = cleanLabel(firstStrong.textContent);
    const description = cleanLabel(directText.slice(firstStrong.textContent.trim().length).replace(/^\s*[:–—-]\s*/, ""));
    if (description) {
      const children = /[,;]/.test(description)
        ? parseInlineChildren(description)
        : [{ label: description, children: [] }];
      return { label: title, children: [...nestedTopics, ...children] };
    }
    return { label: title, children: nestedTopics };
  }

  return { label: cleanLabel(directText), children: nestedTopics };
}

function parseList(listElement) {
  return Array.from(listElement.children)
    .filter(child => child.tagName === "LI")
    .map(parseListItem)
    .filter(topic => topic.label || topic.children.length);
}

function isModuleHeading(element) {
  return /^module\s+\d+\b/i.test(element.textContent.trim());
}

function isEndSection(element) {
  return /^(course outcomes?|course metadata|source(?: and editorial notes)?|transcription notes|update history|document information)/i
    .test(element.textContent.trim());
}

function assignTopicIds(topic, parentId, index) {
  const id = `${parentId}/${slug(topic.label)}${index > 0 ? `-${index + 1}` : ""}`;
  return {
    id,
    label: topic.label,
    children: topic.children.map((child, childIndex) => assignTopicIds(child, id, childIndex))
  };
}

function buildOutline(markdown) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = marked.parse(markdown, { gfm: true, breaks: false });
  const elements = Array.from(wrapper.children);
  const moduleIndexes = elements.map((element, index) => isModuleHeading(element) ? index : -1).filter(index => index >= 0);

  return moduleIndexes.map((startIndex, moduleIndex) => {
    const heading = elements[startIndex];
    let endIndex = moduleIndexes[moduleIndex + 1] ?? elements.length;
    for (let index = startIndex + 1; index < endIndex; index += 1) {
      const element = elements[index];
      if (/^H[2-6]$/.test(element.tagName) && isEndSection(element)) {
        endIndex = index;
        break;
      }
    }

    const moduleLabel = cleanLabel(heading.textContent);
    const moduleNumber = (moduleLabel.match(/^Module\s+(\d+)/i) || ["", String(moduleIndex + 1)])[1];
    const moduleId = `module-${moduleNumber}-${slug(moduleLabel)}`;
    const topics = [];
    let currentGroup = null;

    for (let index = startIndex + 1; index < endIndex; index += 1) {
      const element = elements[index];
      if (/^H[3-6]$/.test(element.tagName)) {
        currentGroup = { label: cleanLabel(element.textContent), children: [] };
        topics.push(currentGroup);
      } else if (element.tagName === "UL" || element.tagName === "OL") {
        const parsedTopics = parseList(element);
        if (currentGroup) currentGroup.children.push(...parsedTopics);
        else topics.push(...parsedTopics);
      }
    }

    return {
      id: moduleId,
      label: moduleLabel,
      topics: topics.map((topic, topicIndex) => assignTopicIds(topic, moduleId, topicIndex))
    };
  });
}

async function loadSubject(subject) {
  if (cache.has(subject.id)) return cache.get(subject.id);
  if (pendingLoads.has(subject.id)) return pendingLoads.get(subject.id);
  const request = (async () => {
    const response = await fetch(`https://raw.githubusercontent.com/Midhun777/mca-syllabus/main/${subject.path}`);
    if (!response.ok) throw new Error(`Could not load ${subject.name}`);
    const markdown = await response.text();
    cache.set(subject.id, markdown);
    if (!window.marked) throw new Error("Markdown renderer unavailable");
    outlines.set(subject.id, buildOutline(markdown));
    return markdown;
  })();
  pendingLoads.set(subject.id, request);
  try {
    return await request;
  } finally {
    pendingLoads.delete(subject.id);
  }
}

function getProgress(subjectId, topics) {
  let total = 0;
  let completed = 0;
  const checked = savedProgress[subjectId] || {};

  function visit(topic) {
    if (topic.children.length) {
      topic.children.forEach(visit);
      return;
    }
    total += 1;
    if (checked[topic.id] === true) completed += 1;
  }

  topics.forEach(visit);
  return { total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}

function getSubjectProgress(subjectId) {
  return getProgress(subjectId, (outlines.get(subjectId) || []).flatMap(module => module.topics));
}

function getAllProgress() {
  const totals = subjects.reduce((sum, subject) => {
    const progress = getSubjectProgress(subject.id);
    return { total: sum.total + progress.total, completed: sum.completed + progress.completed };
  }, { total: 0, completed: 0 });
  return { ...totals, percent: totals.total ? Math.round((totals.completed / totals.total) * 100) : 0 };
}

function renderHomeProgress() {
  const progress = getAllProgress();
  const percent = document.querySelector("#home-progress-percent");
  const bar = document.querySelector("#home-progress-bar");
  const count = document.querySelector("#home-progress-count");
  if (percent) percent.innerHTML = `${progress.percent}<span>%</span>`;
  if (bar) bar.style.width = `${progress.percent}%`;
  if (count) count.textContent = `${progress.completed} of ${progress.total} topics completed`;
}

function renderList(query = "") {
  const term = query.trim().toLowerCase();
  const filtered = subjects.filter(subject =>
    (subject.name + " " + subject.id + " " + subject.code).toLowerCase().includes(term)
  );

  list.innerHTML = filtered.map(subject => {
    const progress = getSubjectProgress(subject.id);
    const percent = progress.total ? `${progress.percent}%` : "—";
    const barWidth = progress.total ? progress.percent : 0;
    return `
      <button class="subject-item ${active === subject.id ? "active" : ""}" data-id="${escapeHtml(subject.id)}" type="button">
        <span class="subject-name">${escapeHtml(subject.name)}</span>
        <span class="code">${escapeHtml(subject.code)}</span>
        <span class="subject-progress-row">
          <span class="subject-progress-track"><span style="width:${barWidth}%"></span></span>
          <span class="subject-percent">${percent}</span>
        </span>
      </button>`;
  }).join("");

  document.querySelector("#subject-count").textContent = String(filtered.length).padStart(2, "0");
  list.querySelectorAll("button[data-id]").forEach(button => {
    button.addEventListener("click", () => openSubject(button.dataset.id));
  });
  renderHomeProgress();
}

function renderTopicTree(topics, subjectId) {
  return topics.map(topic => {
    if (topic.children.length) {
      const stats = getProgress(subjectId, [topic]);
      return `
        <div class="topic-branch">
          <label class="topic-parent-check">
            <input type="checkbox" data-group-toggle="${escapeHtml(topic.id)}" ${stats.total && stats.completed === stats.total ? "checked" : ""}>
            <span>${escapeHtml(topic.label)}</span>
          </label>
          <div class="topic-branch-children">${renderTopicTree(topic.children, subjectId)}</div>
        </div>`;
    }
    const checked = savedProgress[subjectId]?.[topic.id] === true;
    return `
      <label class="topic-check ${checked ? "is-checked" : ""}">
        <input type="checkbox" data-topic-id="${escapeHtml(topic.id)}" ${checked ? "checked" : ""}>
        <span>${escapeHtml(topic.label)}</span>
      </label>`;
  }).join("");
}

function findTopic(topics, id) {
  for (const topic of topics) {
    if (topic.id === id) return topic;
    const nested = findTopic(topic.children, id);
    if (nested) return nested;
  }
  return null;
}

function setTopicsChecked(subjectId, topics, checked) {
  if (!savedProgress[subjectId]) savedProgress[subjectId] = {};
  function visit(topic) {
    if (topic.children.length) {
      topic.children.forEach(visit);
    } else if (checked) {
      savedProgress[subjectId][topic.id] = true;
    } else {
      delete savedProgress[subjectId][topic.id];
    }
  }
  topics.forEach(visit);
}

function syncTrackerCheckboxes(subjectId) {
  const modules = outlines.get(subjectId) || [];
  trackerView.querySelectorAll("input[data-topic-id]").forEach(checkbox => {
    checkbox.checked = savedProgress[subjectId]?.[checkbox.dataset.topicId] === true;
    checkbox.closest(".topic-check")?.classList.toggle("is-checked", checkbox.checked);
  });

  trackerView.querySelectorAll("input[data-group-toggle]").forEach(checkbox => {
    const topic = modules.flatMap(module => module.topics).map(root => findTopic([root], checkbox.dataset.groupToggle)).find(Boolean);
    const stats = topic ? getProgress(subjectId, [topic]) : { total: 0, completed: 0 };
    checkbox.checked = stats.total > 0 && stats.completed === stats.total;
    checkbox.indeterminate = stats.completed > 0 && stats.completed < stats.total;
  });

  trackerView.querySelectorAll("input[data-module-toggle]").forEach(checkbox => {
    const module = modules.find(item => item.id === checkbox.dataset.moduleToggle);
    const stats = module ? getProgress(subjectId, module.topics) : { total: 0, completed: 0 };
    checkbox.checked = stats.total > 0 && stats.completed === stats.total;
    checkbox.indeterminate = stats.completed > 0 && stats.completed < stats.total;
  });
}

function renderTrackerView(subjectId) {
  const subject = subjects.find(item => item.id === subjectId);
  const modules = outlines.get(subjectId) || [];
  if (!modules.length) {
    trackerView.innerHTML = `
      <div class="tracker-empty">
        <h2>Checklist not available yet</h2>
        <p>The current repository page for ${escapeHtml(subject?.name || "this subject")} does not include a detailed module or topic breakdown. Add the detailed syllabus to its README to make it trackable here.</p>
      </div>`;
    return;
  }

  const progress = getSubjectProgress(subjectId);
  trackerView.innerHTML = `
    <section class="tracker-summary">
      <div>
        <p class="eyebrow">SUBJECT PROGRESS</p>
        <h2>${escapeHtml(subject.name)}</h2>
        <p class="tracker-summary-copy"><span id="tracker-completed">${progress.completed}</span> of <span id="tracker-total">${progress.total}</span> topics completed</p>
      </div>
      <div class="tracker-percent" id="tracker-percent">${progress.percent}%</div>
      <div class="tracker-overall-track"><span id="tracker-overall-bar" style="width:${progress.percent}%"></span></div>
    </section>
    <div class="tracker-instruction">Tick a topic only after you have studied it. Progress is saved automatically in this browser.</div>
    <div class="module-list">
      ${modules.map((module, index) => {
        const moduleProgress = getProgress(subjectId, module.topics);
        return `
          <div class="module-card">
            <input class="module-toggle" type="checkbox" data-module-toggle="${escapeHtml(module.id)}" aria-label="Mark all topics in ${escapeHtml(module.label)} as complete" ${moduleProgress.total && moduleProgress.completed === moduleProgress.total ? "checked" : ""}>
            <details ${index === 0 ? "open" : ""}>
              <summary>
                <span class="module-summary-main">
                  <span class="module-title">${escapeHtml(module.label)}</span>
                  <span class="module-count" data-module-count="${escapeHtml(module.id)}">${moduleProgress.completed}/${moduleProgress.total} · ${moduleProgress.percent}%</span>
                </span>
                <span class="module-progress-track"><span data-module-bar="${escapeHtml(module.id)}" style="width:${moduleProgress.percent}%"></span></span>
                <span class="module-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div class="module-topics">${renderTopicTree(module.topics, subjectId) || "<p class=\"tracker-no-topics\">No individual topics are listed for this module yet.</p>"}</div>
            </details>
          </div>`;
      }).join("")}
    </div>`;
  syncTrackerCheckboxes(subjectId);
}

function updateTrackerProgress(subjectId) {
  const progress = getSubjectProgress(subjectId);
  syncTrackerCheckboxes(subjectId);
  const completed = document.querySelector("#tracker-completed");
  if (completed) completed.textContent = progress.completed;
  const total = document.querySelector("#tracker-total");
  if (total) total.textContent = progress.total;
  const percent = document.querySelector("#tracker-percent");
  if (percent) percent.textContent = `${progress.percent}%`;
  const overallBar = document.querySelector("#tracker-overall-bar");
  if (overallBar) overallBar.style.width = `${progress.percent}%`;

  (outlines.get(subjectId) || []).forEach(module => {
    const stats = getProgress(subjectId, module.topics);
    const count = Array.from(trackerView.querySelectorAll("[data-module-count]"))
      .find(element => element.dataset.moduleCount === module.id);
    const bar = Array.from(trackerView.querySelectorAll("[data-module-bar]"))
      .find(element => element.dataset.moduleBar === module.id);
    if (count) count.textContent = `${stats.completed}/${stats.total} · ${stats.percent}%`;
    if (bar) bar.style.width = `${stats.percent}%`;
  });
  renderList(search.value);
}

function setSubjectView(view) {
  const showTracker = view === "tracker";
  content.classList.toggle("hidden", showTracker);
  trackerView.classList.toggle("hidden", !showTracker);
  document.querySelector("#view-syllabus").classList.toggle("active", !showTracker);
  document.querySelector("#view-tracker").classList.toggle("active", showTracker);
  document.querySelector("#view-syllabus").setAttribute("aria-pressed", String(!showTracker));
  document.querySelector("#view-tracker").setAttribute("aria-pressed", String(showTracker));
  if (showTracker) renderTrackerView(active);
}

async function openSubject(id, view = "syllabus") {
  const subject = subjects.find(item => item.id === id);
  if (!subject) return;

  active = id;
  setMobileActive("mobile-subjects");
  renderList(search.value);
  welcome.classList.add("hidden");
  dashboard.classList.add("hidden");
  panel.classList.add("hidden");
  content.classList.remove("hidden");
  trackerView.classList.add("hidden");
  document.querySelector("#view-tabs").classList.remove("hidden");
  error.classList.add("hidden");
  loading.classList.remove("hidden");
  trackerLink.classList.remove("active");
  source.href = `https://github.com/Midhun777/mca-syllabus/blob/main/${subject.path}`;
  document.querySelector("#subject-type").textContent = `${subject.type} · SEMESTER I`;

  try {
    const markdown = await loadSubject(subject);
    if (!window.marked) throw new Error("Markdown renderer unavailable");
    content.innerHTML = marked.parse(markdown, { gfm: true, breaks: false });
    loading.classList.add("hidden");
    renderList(search.value);
    panel.classList.remove("hidden");
    setSubjectView(view);
    history.replaceState(null, "", `#${encodeURIComponent(id)}`);
  } catch (loadError) {
    loading.classList.add("hidden");
    error.classList.remove("hidden");
  }
}

function renderTrackerDashboard() {
  const overall = getAllProgress();
  dashboard.innerHTML = `
    <div class="dashboard-heading">
      <div>
        <p class="eyebrow">MCA · SEMESTER I</p>
        <h2>Study progress</h2>
        <p>Track every topic across your subjects.</p>
      </div>
      <div class="dashboard-overall">
        <strong>${overall.percent}%</strong>
        <span>${overall.completed} / ${overall.total} topics completed</span>
        <span class="dashboard-overall-track"><span style="width:${overall.percent}%"></span></span>
      </div>
    </div>
    <div class="dashboard-subjects">
      ${subjects.map(subject => {
        const progress = getSubjectProgress(subject.id);
        const available = progress.total > 0;
        return `
          <article class="dashboard-subject">
            <div class="dashboard-subject-top">
              <div>
                <h3>${escapeHtml(subject.name)}</h3>
                <p>${escapeHtml(subject.code)} · ${escapeHtml(subject.type)}</p>
              </div>
              <strong>${available ? `${progress.percent}%` : "—"}</strong>
            </div>
            <div class="dashboard-progress-track"><span style="width:${available ? progress.percent : 0}%"></span></div>
            <div class="dashboard-subject-bottom">
              <span>${available ? `${progress.completed} of ${progress.total} topics completed` : "Detailed topic list not available"}</span>
              <button type="button" data-open-tracker="${escapeHtml(subject.id)}">${available ? "Open checklist" : "View subject"} <span aria-hidden="true">→</span></button>
            </div>
          </article>`;
      }).join("")}
    </div>
    <p class="dashboard-note">Your checklist is stored locally in this browser. It is not synced between devices.</p>`;

  dashboard.querySelectorAll("[data-open-tracker]").forEach(button => {
    button.addEventListener("click", () => {
      const subject = subjects.find(item => item.id === button.dataset.openTracker);
      openSubject(subject.id, outlines.get(subject.id)?.length ? "tracker" : "syllabus");
    });
  });
}

async function openTrackerDashboard() {
  active = "";
  setMobileActive("mobile-tracker");
  renderList(search.value);
  welcome.classList.add("hidden");
  panel.classList.add("hidden");
  loading.classList.add("hidden");
  error.classList.add("hidden");
  dashboard.classList.remove("hidden");
  trackerLink.classList.add("active");
  dashboard.innerHTML = `<div class="dashboard-loading">Loading subject topics…</div>`;
  history.replaceState(null, "", "#study-tracker");

  await Promise.all(subjects.map(subject => loadSubject(subject).catch(() => null)));
  renderList(search.value);
  renderTrackerDashboard();
}

function setMobileActive(id) {
  document.querySelectorAll(".mobile-nav-item").forEach(item => item.classList.remove("active"));
  const activeItem = document.querySelector(`#${id}`);
  if (activeItem) activeItem.classList.add("active");
}

function openHome() {
  active = "";
  renderList(search.value);
  welcome.classList.remove("hidden");
  panel.classList.add("hidden");
  dashboard.classList.add("hidden");
  loading.classList.add("hidden");
  error.classList.add("hidden");
  document.querySelector("#view-tabs").classList.add("hidden");
  trackerLink.classList.remove("active");
  setMobileActive("mobile-home");
  history.replaceState(null, "", location.pathname + location.search);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelector("#home-link").addEventListener("click", event => {
  event.preventDefault();
  openHome();
});

["hero-tracker", "hero-progress-card", "feature-tracker", "welcome-tracker", "mobile-tracker"]
  .forEach(id => document.querySelector(`#${id}`).addEventListener("click", openTrackerDashboard));

document.querySelector("#mobile-home").addEventListener("click", openHome);
document.querySelector("#mobile-subjects").addEventListener("click", () => setMobileActive("mobile-subjects"));

search.addEventListener("input", () => renderList(search.value));

document.querySelector("#view-syllabus").addEventListener("click", () => setSubjectView("syllabus"));
document.querySelector("#view-tracker").addEventListener("click", () => setSubjectView("tracker"));
trackerLink.addEventListener("click", openTrackerDashboard);

trackerView.addEventListener("change", event => {
  const checkbox = event.target.closest("input[data-topic-id], input[data-group-toggle], input[data-module-toggle]");
  if (!checkbox || !active) return;

  if (checkbox.dataset.topicId) {
    if (!savedProgress[active]) savedProgress[active] = {};
    if (checkbox.checked) savedProgress[active][checkbox.dataset.topicId] = true;
    else delete savedProgress[active][checkbox.dataset.topicId];
  } else if (checkbox.dataset.groupToggle) {
    const modules = outlines.get(active) || [];
    const topic = modules.flatMap(module => module.topics).map(root => findTopic([root], checkbox.dataset.groupToggle)).find(Boolean);
    if (topic) setTopicsChecked(active, [topic], checkbox.checked);
  } else if (checkbox.dataset.moduleToggle) {
    const module = (outlines.get(active) || []).find(item => item.id === checkbox.dataset.moduleToggle);
    if (module) setTopicsChecked(active, module.topics, checkbox.checked);
  }

  saveProgress();
  updateTrackerProgress(active);
});

renderList();
const initial = decodeURIComponent(location.hash.slice(1));
if (initial === "study-tracker") openTrackerDashboard();
else if (subjects.some(subject => subject.id === initial)) openSubject(initial);

async function preloadSubjectData() {
  await Promise.all(subjects.map(subject => loadSubject(subject).catch(() => null)));
  renderList(search.value);
}

preloadSubjectData();
