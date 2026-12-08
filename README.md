# Offer Workbench

**从一个岗位，到一份定向简历，再到每一次跟进。**

一个本地优先的求职工作台。把散落在招聘网站、Word、备忘录和表格里的准备工作，收进同一套流程；你负责判断与实际提交，工作台负责保存材料、排版与追踪。

[开始使用](#开始使用) · [完整指南](docs/USER_GUIDE.md) · [下载版本](https://github.com/zaynwong981/offer-workbench/releases) · [开发路线](PROJECT.md)

## 移动端原型 · 待验收

v0.10.0先提供微信小程序的[HTML交互Demo](docs/design/MOBILE_DEMO.md)，用三页体验简历、机会推进与个人设置。运行 `python3 scripts/mobile_demo.py`，打开 `http://127.0.0.1:8770/mobile-demo/`。无需安装PC依赖；Windows可用 `python`。

该原型只使用虚构样例：登录、OCR、AI和PDF导出均未接入。薪酬与日程冲突复用或实现本机计算；PC稳定版仍为v0.9.1，两端不共享数据。原型验收后再进入小程序真实开发。

## 求职准备，放在一起看

![以虚构资料展示简历、通知、项目材料与跟进场景](docs/media/workflow-demo.gif)

[观看场景式功能展示 MP4](https://github.com/zaynwong981/offer-workbench/blob/main/docs/media/workflow-demo.mp4) · [试用同一套合成案例](docs/DEMO.md)

MP4为48秒、30fps场景动画，结合真实功能截图展示用户痛点与对应功能；GIF为12秒精选预览。资料全部虚构，不是连续操作录像或真实招聘结果。登录、联系与投递仍由本人完成。

```text
收集岗位 → 查看匹配依据 → 复用或定制简历 → 预览并导出 PDF
                                              ↓
                比较薪酬 ← 安排笔试／面试 ← 本人提交后记录进度
```

| 任务 | 在工作台完成什么 |
|---|---|
| 找到值得投入的机会 | 粘贴岗位详情和链接，或按需连接 BOSS 搜索；用分栏查看岗位、按偏好排序，记下看过与取舍原因 |
| 为公司准备一份简历 | 共用个人资料与照片，维护多个方向，复制岗位专属版本并手动微调 |
| 整理真实经历 | 素材标来源与核实状态，在简历段落旁调用AI，核实后采纳或撤销 |
| 摆脱反复排版 | 直接预览真实 PDF、检查页数、裁剪照片，一键导出并保留历史文件 |
| 记住实际进展 | 关联岗位与简历，集中准备沟通文字和作品；本人确认后留存当时的PDF、渠道与时间；分别记录反馈渠道和实际进展 |
| 安排笔试与面试 | 粘贴通知、本机提取并核对；月历看安排、DDL与冲突，导出ICS |
| 整理项目与材料 | 复用项目成果，按公司／岗位列清单，确认投递时保留实际选择的材料版本标识 |
| 判断待遇是否值得 | 北京／上海／广州／深圳／杭州薪酬估算，比较全年税后到手和社保公积金扣款 |

### v0.9.0：把通知、材料和真实进展接起来

收到面试通知后，粘贴原文，在本机提取时间和地点，核对后保存到日历。项目成果可按岗位复用，材料清单区分待准备和已准备；确认投递时再勾选实际提交的版本。岗位来源、投递渠道和反馈渠道分开记录，未知时间留空，无回复不会自动记成拒绝。

求职备份升级为v5，兼容导入v1–v4。材料留档保存名称、版本标识、链接和备注，不复制链接文件本身；历史PDF仍保留原文件。

在简历中打开经历素材库，或点击段落旁的「AI润色」，对照原文查看润色和精简建议，手动调整后确认替换；后续没有修改时可以撤销。在「找岗位」分析已保存岗位的要求，也能从所选简历探索行业和岗位方向，供下一次搜索参考。岗位要求按分类显示关键词标签，并总结候选人画像；探索方向附岗位搜索词，点击即可填入搜索框，保留城市等条件，由你决定何时搜索。

在「偏好与设置」管理多个模型，支持 OpenAI、Anthropic、DeepSeek 和自定义兼容接口。添加、测试、编辑、选择与删除集中完成；配置后点击AI操作即发送对应内容，不再重复弹确认。本机不设置每日Token或请求配额，服务商的计费与限流仍适用。

[配置AI与使用边界](docs/reference/AI_PROVIDERS.md)。手动编辑、岗位统计、日历与薪酬无需模型连接。简历支持方向母版、岗位草稿、归档和搜索，最多500份；PDF保留最低可读字号，放不下一页会提示多页。

[查看用户旅程与原始流程对照](docs/design/USER_JOURNEY.md) · [查看政策来源与限制](docs/reference/SALARY_POLICY_SOURCES.md)

演示使用合成资料，不展示未经验证的模型效果、用户规模或效率提升；没有联系招聘方。历史视频仍可在旧版本标签中查看。

## 开始使用

需要 Python 3.11+ 和本机中文 TrueType 字体。无需 Node、构建工具、账号注册或模型 API Key。BOSS CLI 是可选依赖，未连接也能完成手动岗位与简历流程。

### 让AI工具协助安装

在 Codex、Claude Code 或 WorkBuddy、DeepSeek Harness 中复制这句话即可；工具需要具备本机文件和命令执行权限：

> 请把 https://github.com/zaynwong981/offer-workbench 的最新稳定版本安装到我选择的新目录。先阅读 README 和 PROJECT.md，检查 Python 3.11+ 与中文字体，用独立 venv 安装 requirements.txt，启动 server.py --open 并核对 /health。不覆盖已有工作台或个人数据；无需读取个人简历，也无需API Key、招聘平台登录或对外发送信息。安装完成后告诉我启动和停止方式，示例数据另存到 demo-data。

### 自己安装

下载 [Release 源码包](https://github.com/zaynwong981/offer-workbench/releases/latest) 解压，或克隆：

```sh
git clone https://github.com/zaynwong981/offer-workbench.git
cd offer-workbench
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py --open
```

Windows 使用 `python -m venv .venv` 和 `.venv\Scripts\python -m pip install -r requirements.txt`，然后双击 `start.bat`。macOS 可在安装依赖后双击 `打开简历工作台.command`。Linux 安装中文字体，例如 `fonts-wqy-zenhei`。自定义字体见 [使用文档](docs/USER_GUIDE.md)。

首次启动为空白资料。想先看效果，可按[示例说明](docs/DEMO.md)创建独立合成数据。

浏览器默认打开简历页 `http://127.0.0.1:8766/`。顶部进入「简历工作台」或「求职工作台」，右上角「使用指引」介绍完整操作。

## 资料与使用边界

- **默认本机保存，无遥测。** `data/` 保存简历、照片、岗位、日程与历史PDF留档；`exports/` 保存 PDF，可用本地配置改路径。它们不进入 Git 和发布包。
- **提交由你确认。** 不自动发消息、上传附件、代投、处理登录或验证码；导出 PDF 不代表投递成功。
- **事实保持可核验。** 当前匹配是可解释的词项证据，不是录用预测；AI改写只处理所选内容，引用与数字检查不能代替本人核实，不自动扩写履历。
- **外部连接可选。** BOSS 接入依赖社区 CLI，平台变化会影响可用性；遇风险停止，不自动重试。分页和部分薪资完整性仍待在线验收。
- **日历是本地安排。** 使用北京时间；ICS 为手动导入快照，无后台提醒或双向同步。薪酬是固定参数估算，实际以单位和税务申报为准。
- **面向单机个人使用。** 服务仅监听回环地址，不应直接暴露公网。无需把个人备份上传 GitHub。

## 开发与持续迭代

[PROJECT.md](PROJECT.md) 是唯一需求、决策与交接入口，含四阶段路线和跨对话／工具迁移提示。新贡献先读 [AGENTS.md](AGENTS.md) 和 [CONTRIBUTING.md](CONTRIBUTING.md)。

```text
app/
  backend/          本机 HTTP、简历 PDF、岗位与日程、BOSS 适配器
  frontend/         HTML 页面，js/、css/、config/ 与 vendor/
docs/               使用指南、架构、验收、演示与发布回滚
scripts/            合成演示、源码打包、隐私检查、备份恢复
tests/              匿名后端与前端回归
server.py           保持兼容的启动入口
PROJECT.md          需求、决策和迁移入口
```

运行 `python -m unittest discover -s tests -v`、`node tests/test_editor_state.js` 和 `node --test tests/test_*.js`。公开提交只使用源码白名单，并执行 `python scripts/privacy_check.py`。GitHub CI 覆盖 macOS／Windows／Ubuntu。

版本标签触发校验与源码发布。升级先备份，回滚恢复到新目录验证，详见 [发布与回滚](docs/RELEASING.md)。历史版本不覆盖，个人数据不随代码回退。

## 项目与贡献

由 [ZaynWong](https://github.com/zaynwong981) 开发维护，欢迎通过 [Issues](https://github.com/zaynwong981/offer-workbench/issues) 提交去除个人资料的复现步骤与使用反馈。

自有代码采用 [MIT](LICENSE)；PDF.js、依赖及字体边界见 [第三方说明](THIRD_PARTY_NOTICES.md)。
