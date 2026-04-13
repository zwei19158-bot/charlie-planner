# 查理的今日安排

拉子夯为查理做的专属日程小工具。

## 技术栈

- 原生 `HTML + CSS + JavaScript`
- `localStorage` 本地保存
- `manifest.webmanifest` + `service worker` 提供基础 PWA 能力

## 功能

- 添加任务：名称、优先级、预计时长
- 自动排程：默认按 `08:00 - 22:00` 生成今天的时间轴
- 排程规则：先按优先级，再按时长从短到长
- 手动调整：支持将未完成任务拖拽排序，也保留上移/下移按钮
- 标记完成、删除、恢复
- 重置今天安排、清空全部任务
- 本地保存，刷新后不丢失
- 深色模式

## 结构

- `index.html`：页面结构
- `styles.css`：移动端优先样式与主题
- `js/storage.js`：本地存储与任务创建
- `js/planner.js`：自动排程、排序与时间换算
- `js/ui.js`：文案与渲染模板
- `js/app.js`：事件、状态和主流程
- `manifest.webmanifest`：主屏幕安装配置
- `sw.js`：基础离线缓存
- `icons/`：应用图标
