const TASKS_KEY = "tasks";
const COMPLETED_KEY = "completedTasks";
const LEGACY_TASKS_KEY = "charlieScheduleTasks";
const LEGACY_COMPLETED_KEY = "charlieScheduleCompletedTasks";
const DAY_START_MINUTES = 8 * 60;
const DAY_END_MINUTES = 22 * 60;

const taskForm = document.querySelector("#task-form");
const nameInput = document.querySelector("#task-name");
const priorityInput = document.querySelector("#task-priority");
const durationInput = document.querySelector("#task-duration");
const timelineList = document.querySelector("#timeline-list");
const timelineEmpty = document.querySelector("#timeline-empty");
const taskList = document.querySelector("#task-list");
const taskEmpty = document.querySelector("#task-empty");
const overflowList = document.querySelector("#overflow-list");
const overflowSection = document.querySelector("#overflow-section");
const completedList = document.querySelector("#completed-list");
const completedEmpty = document.querySelector("#completed-empty");
const autoscheduleButton = document.querySelector("#autoschedule-button");
const resetButton = document.querySelector("#reset-button");
const exportButton = document.querySelector("#export-button");
const clearButton = document.querySelector("#clear-button");
const activeCount = document.querySelector("#active-count");
const activeDuration = document.querySelector("#active-duration");
const completedCount = document.querySelector("#completed-count");
const toast = document.querySelector("#toast");

let toastTimer = null;
let tasks = loadArray(TASKS_KEY, LEGACY_TASKS_KEY);
let completedTasks = loadArray(COMPLETED_KEY, LEGACY_COMPLETED_KEY);

normalizeState();
saveState();
render();

function loadArray(key, legacyKey) {
  try {
    const current = localStorage.getItem(key);
    if (current) {
      const parsed = JSON.parse(current);
      return Array.isArray(parsed) ? parsed : [];
    }

    if (legacyKey) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        return Array.isArray(parsed) ? parsed : [];
      }
    }
  } catch (error) {
    console.warn(`Failed to read ${key}`, error);
  }

  return [];
}

function normalizeState() {
  tasks = tasks
    .filter((task) => task && typeof task === "object")
    .map((task, index) => ({
      id: task.id || crypto.randomUUID(),
      name: String(task.name || task.title || "").trim(),
      priority: clampNumber(task.priority, 3, 1, 5),
      duration: clampNumber(task.duration, 30, 5, 24 * 60),
      createdAt: Number(task.createdAt) || Date.now() + index,
      order: Number.isFinite(task.order) ? Number(task.order) : index,
    }))
    .filter((task) => task.name);

  completedTasks = completedTasks
    .filter((task) => task && typeof task === "object")
    .map((task, index) => ({
      id: task.id || crypto.randomUUID(),
      name: String(task.name || task.title || "").trim(),
      priority: clampNumber(task.priority, 3, 1, 5),
      duration: clampNumber(task.duration, 30, 5, 24 * 60),
      createdAt: Number(task.createdAt) || Date.now() + index,
      completedAt: Number(task.completedAt) || Date.now(),
    }))
    .filter((task) => task.name);

  resequenceTasks();
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

function saveState() {
  localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  localStorage.setItem(COMPLETED_KEY, JSON.stringify(completedTasks));
  localStorage.removeItem(LEGACY_TASKS_KEY);
  localStorage.removeItem(LEGACY_COMPLETED_KEY);
}

function resequenceTasks() {
  tasks = tasks
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((task, index) => ({ ...task, order: index }));
}

function sortForAutoSchedule(list) {
  return [...list].sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    if (a.duration !== b.duration) {
      return a.duration - b.duration;
    }
    return a.createdAt - b.createdAt;
  });
}

function buildScheduleData() {
  const orderedTasks = [...tasks].sort((a, b) => a.order - b.order);
  let cursor = DAY_START_MINUTES;

  const scheduled = [];
  const overflow = [];

  orderedTasks.forEach((task) => {
    const end = cursor + task.duration;
    if (end <= DAY_END_MINUTES) {
      scheduled.push({
        ...task,
        startMinutes: cursor,
        endMinutes: end,
      });
      cursor = end;
      return;
    }

    overflow.push(task);
  });

  return { orderedTasks, scheduled, overflow };
}

function render() {
  resequenceTasks();
  const { orderedTasks, scheduled, overflow } = buildScheduleData();

  renderStats();
  renderTimeline(scheduled);
  renderTaskList(orderedTasks, overflow);
  renderCompletedList();
}

function renderStats() {
  activeCount.textContent = String(tasks.length);
  activeDuration.textContent = `${tasks.reduce((sum, task) => sum + task.duration, 0)} 分`;
  completedCount.textContent = String(completedTasks.length);
}

function renderTimeline(scheduled) {
  timelineList.innerHTML = "";

  scheduled.forEach((task) => {
    const item = document.createElement("li");
    item.className = "timeline-item";
    item.innerHTML = `
      <span class="timeline-time">${formatMinutes(task.startMinutes)} - ${formatMinutes(task.endMinutes)}</span>
      <div class="timeline-card">
        <div class="task-head">
          <div>
            <div class="timeline-name">${escapeHtml(task.name)}</div>
            <div class="timeline-meta">
              <span>优先级 ${task.priority}</span>
              <span>${task.duration} 分钟</span>
            </div>
          </div>
          <span class="priority-badge">P${task.priority}</span>
        </div>
      </div>
    `;
    timelineList.appendChild(item);
  });

  timelineEmpty.hidden = scheduled.length > 0;
}

function renderTaskList(orderedTasks, overflow) {
  taskList.innerHTML = "";
  overflowList.innerHTML = "";

  orderedTasks.forEach((task, index) => {
    const item = document.createElement("li");
    item.innerHTML = createTaskCard(task, index, orderedTasks.length, false);
    bindTaskCardEvents(item, task.id);

    if (overflow.some((entry) => entry.id === task.id)) {
      overflowList.appendChild(item);
    } else {
      taskList.appendChild(item);
    }
  });

  taskEmpty.hidden = orderedTasks.length > 0;
  overflowSection.hidden = overflow.length === 0;
}

function renderCompletedList() {
  completedList.innerHTML = "";
  const sortedCompleted = [...completedTasks].sort((a, b) => b.completedAt - a.completedAt);

  sortedCompleted.forEach((task) => {
    const item = document.createElement("li");
    item.innerHTML = `
      <div class="task-card">
        <div class="task-head">
          <div>
            <div class="task-name">${escapeHtml(task.name)}</div>
            <div class="task-meta">
              <span>优先级 ${task.priority}</span>
              <span>${task.duration} 分钟</span>
              <span>${formatDateTime(task.completedAt)} 完成</span>
            </div>
          </div>
          <span class="priority-badge">已完成</span>
        </div>
        <div class="task-actions">
          <button type="button" class="task-button full" data-action="delete-completed" data-task-id="${task.id}">删除记录</button>
        </div>
      </div>
    `;
    item.querySelector("[data-action='delete-completed']").addEventListener("click", () => {
      completedTasks = completedTasks.filter((entry) => entry.id !== task.id);
      saveState();
      render();
      showToast("已删除完成记录");
    });
    completedList.appendChild(item);
  });

  completedEmpty.hidden = sortedCompleted.length > 0;
}

function createTaskCard(task, index, total, isOverflow) {
  return `
    <div class="task-card">
      <div class="task-head">
        <div>
          <div class="task-name">${escapeHtml(task.name)}</div>
          <div class="task-meta">
            <span>优先级 ${task.priority}</span>
            <span>${task.duration} 分钟</span>
            <span>${isOverflow ? "未排入今天" : `顺位 ${index + 1}`}</span>
          </div>
        </div>
        <span class="priority-badge">P${task.priority}</span>
      </div>
      <div class="task-actions">
        <button type="button" class="task-button" data-action="move-up" data-task-id="${task.id}" ${index === 0 ? "disabled" : ""}>上移</button>
        <button type="button" class="task-button" data-action="move-down" data-task-id="${task.id}" ${index === total - 1 ? "disabled" : ""}>下移</button>
        <button type="button" class="task-button" data-action="complete" data-task-id="${task.id}">完成</button>
        <button type="button" class="task-button" data-action="delete" data-task-id="${task.id}">删除</button>
      </div>
    </div>
  `;
}

function bindTaskCardEvents(container, taskId) {
  container.querySelector("[data-action='move-up']").addEventListener("click", () => moveTask(taskId, -1));
  container.querySelector("[data-action='move-down']").addEventListener("click", () => moveTask(taskId, 1));
  container.querySelector("[data-action='complete']").addEventListener("click", () => completeTask(taskId));
  container.querySelector("[data-action='delete']").addEventListener("click", () => deleteTask(taskId));
}

function addTask(event) {
  event.preventDefault();

  const name = nameInput.value.trim();
  const priority = clampNumber(priorityInput.value, 3, 1, 5);
  const duration = clampNumber(durationInput.value, 30, 5, 24 * 60);

  if (!name) {
    showToast("请先填写任务名称");
    nameInput.focus();
    return;
  }

  tasks.push({
    id: crypto.randomUUID(),
    name,
    priority,
    duration,
    createdAt: Date.now(),
    order: tasks.length,
  });

  autoSchedule(false);
  taskForm.reset();
  priorityInput.value = "3";
  durationInput.value = "30";
  nameInput.focus();
  showToast("任务已添加并完成排程");
}

function autoSchedule(showMessage = true) {
  tasks = sortForAutoSchedule(tasks).map((task, index) => ({ ...task, order: index }));
  saveState();
  render();

  if (showMessage) {
    showToast("已按优先级和时长重新排程");
  }
}

function moveTask(taskId, direction) {
  const ordered = [...tasks].sort((a, b) => a.order - b.order);
  const currentIndex = ordered.findIndex((task) => task.id === taskId);
  const targetIndex = currentIndex + direction;

  if (currentIndex === -1 || targetIndex < 0 || targetIndex >= ordered.length) {
    return;
  }

  [ordered[currentIndex], ordered[targetIndex]] = [ordered[targetIndex], ordered[currentIndex]];
  tasks = ordered.map((task, index) => ({ ...task, order: index }));
  saveState();
  render();
}

function completeTask(taskId) {
  const task = tasks.find((entry) => entry.id === taskId);
  if (!task) {
    return;
  }

  tasks = tasks.filter((entry) => entry.id !== taskId);
  completedTasks.push({
    ...task,
    completedAt: Date.now(),
  });
  resequenceTasks();
  saveState();
  render();
  showToast("已标记为完成");
}

function deleteTask(taskId) {
  tasks = tasks.filter((entry) => entry.id !== taskId);
  resequenceTasks();
  saveState();
  render();
  showToast("任务已删除");
}

function resetDayPlan() {
  autoSchedule(false);
  showToast("已重置为默认排程");
}

function clearAllTasks() {
  tasks = [];
  completedTasks = [];
  saveState();
  render();
  showToast("已清空全部任务");
}

function exportSchedule() {
  const { scheduled, overflow } = buildScheduleData();
  const lines = [
    "查理专属日程",
    `导出时间：${formatDateTime(Date.now())}`,
    "",
    "【今日时间轴】",
    scheduled.length
      ? scheduled.map((task) => `${formatMinutes(task.startMinutes)}-${formatMinutes(task.endMinutes)} ${task.name} | P${task.priority} | ${task.duration} 分钟`).join("\n")
      : "今天还没有排入任务。",
    "",
    "【未排入今天】",
    overflow.length
      ? overflow.map((task, index) => `${index + 1}. ${task.name} | P${task.priority} | ${task.duration} 分钟`).join("\n")
      : "无",
    "",
    "【已完成】",
    completedTasks.length
      ? [...completedTasks]
          .sort((a, b) => b.completedAt - a.completedAt)
          .map((task, index) => `${index + 1}. ${task.name} | ${formatDateTime(task.completedAt)}`)
          .join("\n")
      : "无",
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `查理专属日程-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("已导出今日安排");
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");

  if (toastTimer) {
    clearTimeout(toastTimer);
  }

  toastTimer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 1800);
}

function formatMinutes(totalMinutes) {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString("zh-CN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

taskForm.addEventListener("submit", addTask);
autoscheduleButton.addEventListener("click", () => autoSchedule(true));
resetButton.addEventListener("click", resetDayPlan);
exportButton.addEventListener("click", exportSchedule);
clearButton.addEventListener("click", clearAllTasks);
