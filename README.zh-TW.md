<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Vellum：app 畫面的草稿在輸送帶上逐塊建好，agent 放上最後一塊，成品畫面送出。草稿進，畫面出。">
</p>
<!-- nav -->
<table><tr><td width="14.29%"><a href="#-搭配-agent"><img src="assets/nav/zh-robot.svg" align="middle" alt="agent"></a></td><td width="14.29%"><a href="#-為何不用-artifact-或-canvas"><img src="assets/nav/zh-star.svg" align="middle" alt="選我！"></a></td><td width="14.29%"><a href="#-安裝"><img src="assets/nav/zh-download.svg" align="middle" alt="安裝"></a></td><td width="14.29%"><a href="#-快速開始"><img src="assets/nav/zh-play.svg" align="middle" alt="開始"></a></td><td width="14.29%"><a href="#-檔案格式"><img src="assets/nav/zh-braces.svg" align="middle" alt="格式"></a></td><td width="14.29%"><a href="#-快捷鍵"><img src="assets/nav/zh-keyboard.svg" align="middle" alt="快捷鍵"></a></td><td width="14.29%"><a href="#-常見問題"><img src="assets/nav/zh-question.svg" align="middle" alt="問答"></a></td></tr></table>
<table><tr><td width="25.00%"><a href="README.md"><img src="assets/nav/zh-lang.svg" align="middle" alt="English"></a></td><td width="25.00%"><a href="https://github.com/zelvet-velvet/vellum/releases/latest"><img src="assets/nav/zh-release.svg" align="middle" alt="最新版本"></a></td><td width="25.00%"><a href="https://obsidian.md"><img src="assets/nav/zh-obsidian.svg" align="middle" alt="Obsidian 1.6.6 以上"></a></td><td width="25.00%"><a href="LICENSE"><img src="assets/nav/zh-license.svg" align="middle" alt="MIT 授權"></a></td></tr></table>
<!-- /nav -->

在 Obsidian 中與 coding agent 一起設計 app、網站與插圖。每個畫面是儲存庫中的一個小檔案，由你與 agent 共同編輯。不需其他設計工具，也不需註冊帳號。

<p align="center"><img src="assets/cards/design.png" alt="Vellum 編輯器中的網站、平板 app、手機 app 與筆記插圖；名為 You 的箭頭指著手機，名為 Agent 的箭頭指著插圖"><br><sub>圖中的 <b>You</b>（你）與 <b>Agent</b> 箭頭僅說明由誰操作，編輯器中不會出現。</sub></p>

## <img src="assets/icons/h/robot.svg" width="13" height="19" alt=""> 搭配 agent

你與 agent 編輯同一批畫面。可讀寫檔案的 agent 皆可使用：Claude Code、Codex、Cursor。

<p align="center"><img src="assets/cards/ask.png" alt="1：在手機畫面上選取清單；2：區塊面板的連結按鈕；3：附上連結向 agent 提出修改；右側為修改後的同一畫面"><br><sub>點選、複製連結、貼給 agent。連結會指明是哪個畫面、區塊或元件。</sub></p>

<p align="center"><img src="assets/cards/review.png" alt="agent 修改過的畫面，與並列修改前後的 Review 視窗，下方為 Revert 與 Accept"><br><sub>agent 修改後先對照前後，再選 <b>Accept</b>（接受）或 <b>Revert</b>（復原）。在畫面上按住 <kbd>B</kbd> 可檢視修改前。</sub></p>

<p align="center"><img src="assets/cards/mocks.png" alt="向 agent 要求三個方案，Review 視窗並列三者，已選取第一個"><br><sub>請 agent 提出幾個方案，並排比較後保留一個。選定之前，正式畫面不會變更。</sub></p>

<p align="center"><img src="assets/cards/file.png" alt="手機畫面上標示的三個區塊，各以箭頭連到檔案中對應的名稱、類型、位置與尺寸"><br><sub>一個畫面一個小檔案，易讀，也方便以 git 比較。agent 依這些檔案實作 app。</sub></p>

<p align="center"><img src="assets/cards/map.png" alt="Map：app 的三個畫面，各自的下方為其開啟的兩個畫面"><br><sub>所有畫面與進入方式一覽，點選即開啟。</sub></p>

<p align="center"><img src="assets/cards/themes.png" alt="主題按鈕選取 tomato，下方為同一手機畫面的 oak、aluminium、tomato、night 與 ink 主題"><br><sub>顏色只需命名一次，即可切換淺色、深色或自訂主題。</sub></p>

[Morellonomicon](https://github.com/zelvet-velvet/Morellonomicon) 的畫面即以此方式與 Claude Code 協作設計。

## <img src="assets/icons/h/question.svg" width="13" height="19" alt=""> 為何不用 artifact 或 canvas

artifact 與 canvas 也能畫出 mockup，但只留在對話中，修改就得重新要求。Vellum 的畫面屬於你：可直接拖曳修改、與程式碼放在一起，並據以實作。

<details>
<summary><b>逐項比較</b><br><sub>七項差異，從修改一處到可用的 agent</sub></summary>

| | artifact 或 canvas | Vellum |
| :--- | :--- | :--- |
| <img src="assets/icons/h/copy.svg" width="12" height="13" alt=""> **修改一處** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 重新要求，或編輯 HTML | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **直接拖曳、調整樣式、輸入數值** |
| <img src="assets/icons/h/braces.svg" width="11" height="13" alt=""> **存放位置** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 對話中 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **儲存庫或專案中：每個畫面一個小檔案，可用 git 管理** |
| <img src="assets/icons/h/robot.svg" width="9" height="13" alt=""> **agent 讀回的內容** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 自己的程式碼，不含你的手動修改 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **你留下的檔案：每個區塊、位置與尺寸** |
| <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **整個 app** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 一次一頁 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **所有畫面，以 Map 串連，於真實裝置外框上** |
| <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **多個方案** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 對話中的新版本 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **與正式畫面並列的 mock，保留其一** |
| <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **agent 的下一次修改** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 直接取代頁面 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **等你確認：按住 <kbd>B</kbd>，再選 Accept 或 Revert** |
| <img src="assets/icons/h/star.svg" width="12" height="13" alt=""> **適用的 agent** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 該對話中的那一個 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **可讀寫檔案的任一個：Claude Code、Codex、Cursor** |
</details>

## <img src="assets/icons/h/download.svg" width="18" height="19" alt=""> 安裝

- **[社群外掛](https://obsidian.md/plugins?id=vellum)**：於 **設定 → 第三方外掛 → 瀏覽** 搜尋 **Vellum**，安裝後啟用
- **[BRAT](https://github.com/TfTHacker/obsidian42-brat)**：新增 beta 外掛 `zelvet-velvet/vellum`
- **手動安裝**：由[最新版本](https://github.com/zelvet-velvet/vellum/releases/latest)下載 `main.js`、`manifest.json` 與 `styles.css`，放入 `<儲存庫>/.obsidian/plugins/vellum/` 後啟用 **Vellum**

## <img src="assets/icons/h/play.svg" width="14" height="19" alt=""> 快速開始

1. 點選側邊欄的 **Vellum** 圖示
2. 自己畫：點選 **New Screen**，新增區塊並放入元件，按 <kbd>Ctrl</kbd> <kbd>S</kbd> 存檔
3. 或請 agent 畫出你的 app：先從命令面板執行 **Vellum: Add the agent guide**，它會在設計資料夾放入與你的 Vellum
   版本相符的 agent 指南 `VELLUM.md`。再將以下內容貼給 agent：

```text
Read Vellum/VELLUM.md in my vault.
將 app 的每一頁寫為 Vellum 畫面，存於 Vellum/<app 名稱>，完成後告訴我資料夾位置。
需要多個方案時，以 Vellum 的 mock 製作，不要做成網頁。
```

想先看看範例？將 [`examples/Vellum Demo.md`](examples/Vellum%20Demo.md) 複製至儲存庫。

**想進一步了解？** 展開有興趣的部分：

<details>
<summary><b>排版畫面</b><br><sub>真實機型、錨點、對齊吸附、測量、輔助線、圖片與圖示</sub></summary>

- <img src="assets/icons/h/devices.svg" width="7" height="13" alt=""> **真實機型**：iPhone 12 至 17、Air 與 SE、Pixel 8、Galaxy S24 / S25 與自訂尺寸（視窗、平板、面板），包含瀏海、安全區域，並可自訂圓角與狀態列。支援直向與橫向
- <img src="assets/icons/h/blocks.svg" width="12" height="13" alt=""> **區塊與錨點**：項目固定於區塊的某一點，保留位移，尺寸可設為 hug、固定或 fill，與原生版面相同
- <img src="assets/icons/h/magnet.svg" width="12" height="13" alt=""> **對齊吸附**：邊緣、中線、邊距、等距與等尺寸，並顯示參考線
- <img src="assets/icons/h/ruler.svg" width="12" height="13" alt=""> **測量**：按住 <kbd>M</kbd> 拖曳框選，顯示框內所有尺寸、間距與內距
- <img src="assets/icons/h/overlays.svg" width="12" height="13" alt=""> **輔助線**：格線、欄位、三分法、黃金比例與螺旋、消失點
- <img src="assets/icons/h/picture.svg" width="12" height="13" alt=""> **圖片與圖示**：圖片使用網址或儲存庫路徑，圖示使用 Lucide 名稱

<p align="center"><img src="assets/measure.gif" width="600" alt="測量：按住 M，從畫面左下外側拖曳到右上外側，顯示每個區塊與項目的尺寸、相互間距與內距"><br><sub><b>測量</b>：按住 <kbd>M</kbd> 拖曳，顯示框內所有尺寸、間距與內距</sub></p>
</details>

<details>
<summary><b>提出、確認與實作</b><br><sub>指定要改的部分、留註記、確認修改、比較方案、實作 app</sub></summary>

- <img src="assets/icons/h/link.svg" width="12" height="13" alt=""> **Copy Reference**（<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>C</kbd>）：將所選內容複製為連結，格式為 `[檔案 › block (id)]`
- <img src="assets/icons/h/marks.svg" width="12" height="13" alt=""> **標註**（<kbd>N</kbd>）：畫面上的註記、區域與參考線。agent 會讀取，也能以標註回覆
- <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **Review**（<kbd>Tab</kbd>）：agent 的修改、mock 與你的編輯各一個分頁。在電腦上為獨立視窗，可放到另一個螢幕。**Undo Last** 可復原上一步
- <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **Mock**：整個畫面或其中一部分的方案。告訴 agent 保留哪一個，你接受後它會刪除其餘方案
- <img src="assets/icons/h/robot.svg" width="9" height="13" alt=""> **實作**：agent 實作 app 後，在 Review 開啟 **Track My Edits**。之後你修改的畫面標示 **Not built**：按 **Copy The Changes**，貼給 agent 並說「實作」
</details>

<details>
<summary><b>檢視整個 app</b><br><sub>Map、共用版型、獨立視窗、主題與匯出</sub></summary>

- <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **Map 與 Show**：以樹狀檢視所有畫面，或逐一預覽，以 <kbd>←</kbd> <kbd>→</kbd> 切換
- <img src="assets/icons/h/frames.svg" width="12" height="13" alt=""> **共用版型**：多個畫面共用同一版型，各畫面僅儲存修改的部分
- <img src="assets/icons/h/window.svg" width="12" height="13" alt=""> **獨立視窗**：編輯器於獨立視窗開啟，每個設計一個視窗，頂列即視窗標題列；手機上設定收於底部面板
- <img src="assets/icons/h/palette.svg" width="13" height="13" alt=""> **主題**：每個設計可有自己的顏色與主題（淺色、深色或自訂名稱），編輯器本身也可另設主題
- <img src="assets/icons/h/download.svg" width="13" height="13" alt=""> **匯出**：將單一或多個畫面、整張 Map 匯出為 PNG（1×、2×、3×）、可在繪圖軟體中編輯的 SVG、單一 PDF（限電腦）或可用任何瀏覽器開啟的單一 HTML，或將設計匯出為單一 JSON 檔；可存入 vault、存至電腦或直接複製
</details>

<details>
<summary><b>給 agent 的說明</b><br><sub>讓 agent 了解 Vellum 的檔案，以及存放位置</sub></summary>

`VELLUM.md` 告訴 agent 如何繪製畫面、何時等你確認。新建設計時，Vellum 會將它放在設計旁，並隨版本更新。

- **讓 agent 讀取**：於 `AGENTS.md` 或 `CLAUDE.md` 加一行指向此檔
- **Claude Code**：執行 **Vellum: Add the agent guide as a Claude Code skill**，之後自動載入
- **尚無說明檔**：執行 **Vellum: Add the agent guide**。自行撰寫的 `VELLUM.md` 不會被覆寫

也可[線上閱讀](docs/for-agents.md)。
</details>

## <img src="assets/icons/h/braces.svg" width="16" height="19" alt=""> 檔案格式

每個設計一個資料夾，每個畫面一個小檔案。

<details>
<summary><b>檔案的內容</b><br><sub>資料夾結構與畫面檔案的簡短範例</sub></summary>

存放設計的資料夾預設為 `Vellum`，可於 **Settings → Vellum → Designs Folder** 變更。

```text
Vellum/
├─ VELLUM.md          給 agent 的說明
└─ Remote/            一個設計
   ├─ _doc.json       裝置、顏色與畫面順序
   ├─ Home.json       一個畫面
   ├─ Settings.json   另一個畫面
   ├─ _before/        agent 的修改與新畫面，保留到你決定為止
   └─ _edited/        你修改前的畫面，保留到 agent 實作為止
```

畫面由數個 **block** 組成，即手機上的方框。每個 block 內放 **item**，依錨點定位：

```jsonc
{"id": "home", "name": "Home", "blocks": [
  {"id": "title", "name": "Title", "kind": "nav", "x": 16, "y": 70, "w": 396, "h": 44,    // 方框，單位為 pt
   "items": [
     {"id": "t1", "type": "text", "v": "HOME", "font": "display", "size": 32, "g": "l"},  // 靠左、垂直置中
     {"id": "i1", "type": "icon", "name": "settings", "g": "r"}                          // 靠右：Lucide 圖示
   ]}
]}
```
</details>

<details>
<summary><b>在筆記中顯示畫面或 Map</b><br><sub>要加入的程式碼區塊與選項</sub></summary>

於筆記加入程式碼區塊，寫上設計名稱：

````text
```vellum
design: Remote
screen: home
```
````

畫面為唯讀，寬度與筆記相同，內容隨設計更新。滑鼠移入時顯示工具列：**Open editor** 與切換其他畫面的箭頭。

| 寫法 | 作用 |
| :--- | :--- |
| `design: Remote` | 以名稱指定設計；不在設計資料夾內則用 `src: 資料夾路徑` |
| `screen: home` | 只顯示該畫面，填 `id` 或名稱 |
| `mode: map` | 顯示 Map：整個設計，或搭配 `screen:` 只顯示該畫面所在的分支。拖曳可移動，<kbd>Ctrl</kbd> + 滾輪縮放，點選畫面即切換 |
| `zoom: 60%` | 縮小顯示。`fit` 一次顯示整個畫面；Map 另有 `width`（該畫面符合框寬）與 `full`（整個分支） |
| `height: 400` | Map 的高度，省略則依內容 |
| `lock: on` | 鎖定 Map 的縮放，仍可拖曳移動與點選 |
| `names: off` · `lines: off` | Map 不顯示畫面名稱 · 不顯示連接線 |
| `toolbar: off` | 不顯示工具列 |

agent 另有[專用說明](docs/for-agents.md)。
</details>

<details>
<summary><b>欄位說明</b><br><sub>檔案可用的所有欄位，供你與 agent 查閱</sub></summary>

| 層級 | 欄位 |
| :--- | :--- |
| **Doc** | `device`（手機的 id，或自訂尺寸 `custom-<w>x<h>`，結尾加 `-tablet`、`-window` 或 `-web` 表示平板、視窗或網頁：視窗與網頁為直角，無狀態列與安全區域）；`safe`、`safeLand`（`top bottom left right`，皆可省略）；`radius`（螢幕圓角，`0` 為直角；省略則用裝置的）；`bar`（狀態列：`style` 為 `ios`、`android` 或 `none`，`fill`、`ink`、`time`；設了 `safe.top` 時高度與其相同）；`colors`（此 App 自己的具名顏色，蓋過設定）；`themes`（具名色盤，蓋在其上，如 `light`、`dark`）與 `theme`（開啟時使用的色盤，或 `auto`：隨 Obsidian 的淺色或深色；省略則用 Obsidian 的顏色）；`build`（`true`：app 已實作成程式碼，你的修改會保留於 `_edited/` 給 agent；於 Review 設定）；`rules`（App 的設計規則：`check` 為 `grid`、`touch`、`margin`（`n` 為 pt 數）、`fit`、`theme`，或 `words`（按鈕不能用的字）；`off: true` 保留但不檢查；或用 `text` 寫一條文字規則；於規則視窗設定） |
| **Page** | `id`（App 內唯一，不更改；`_doc.json` 的 `order` 依此排列）、`name`、`note`、`parent`、`link`（進入方式）、`inherit`（`true`：以上層畫面為版型）、`device`、`bg`、`mock`（待選的方案）、`group`（方案所屬的組別：同一畫面、同一組的方案並排比較）、`blocks`、`land`（橫向排版）、`marks` |
| **Block** | `id`（畫面內唯一，不更改）、`name`、`kind`（`hero nav card list tiles action float`）、`note`、`x y w h`（螢幕 pt）、`bleed`（`true`：可延伸至安全區域；整個在螢幕外的 block 為**草稿**，只在編輯器中顯示於螢幕旁，不實作）、本身外觀：`fill stroke sw r` 與 `sides`（僅部分邊的外框：`"b"`、`"tb"`…）、`lock`（`true`：照常繪製，但在螢幕上點擊會穿透至下層；由 Blocks 清單選取）、`rules`（`false`：設計規則不檢查它，用於刻意不守規則的 block）、`items` |
| **所有 item** | `id`（畫面內唯一，不更改）、`type`（`text rect ellipse line img icon row col group`）、`g`（錨點：`tl t tr l c r bl b br`）、`dx dy`、`w h`（數字、`"hug"` 或 `"fill"`；`"fill"` 時 `dx` / `dy` 為兩端邊距，該方向不看錨點）、`op`（不透明度 0 – 100：`40` 為 40 %；小於 1 視為比例，`0.4` 為 40 %）、`rot`（以中心順時針旋轉的度數，內含項目一併旋轉；`dx dy w h` 仍為未旋轉方框的值；`line` 不適用）、`note`、`lock`（同 block） |
| `text` | `v size wt font color ls lh upper`；`align`（`left center right`）與 `valign`（`top middle bottom`）決定文字在其 `w h` 中的位置，與錨點分開；以及本身外框：`fill stroke sw r pad`（標籤、磚塊、按鈕；設定 `h` 時文字垂直置中） |
| `rect` `ellipse` `line` | `fill stroke sw r`（`r`：單一半徑，或四個：`[tl, tr, br, bl]`）；`ellipse` 加上 `sweep` 只畫其中一段，自 `start`（`0` 為正上方）順時針 `sweep` 度：`stroke` 為弧線，`fill` 為扇形，`cap`（`round butt`）為兩端形狀；`line` 為細長方塊，`h: 1`（或 `w: 1`），顏色取自 `fill`；加上 `from` 與 `to` 則連接兩端，粗細為 `sw`：一端可為項目或區塊的 `id`，移動時會跟著（`"phone"`，或以 `"phone:r"` 指定一側；`gap` 為留白），或區塊內的一點 `[x, y]`；兩者皆可加 `arrow`（`end start both`）、`head`（`open fill dot bar`）、`headSize`、`dash`（`dash dot`）與 `v`（線中央的文字，可配 `size color wt font`）；連接兩端時另有 `path`（`elbow` 為直角折線，以 `r` 設圓角；`curve` 為曲線）與 `bend`（pt：折線中段向右或向下的位移，或曲線的彎曲程度）|
| `img` | `src`（`https://…` 或儲存庫路徑）、`fit`（`cover` · `contain` · `fill`）、`pos`（CSS object-position）、`r` |
| `icon` | `name`（Lucide）、`color size sw` |
| `row` `col` | `items gap pad main cross`、`fill stroke sw r` |
| `group` | `items`，各自以自己的 `g dx dy` 放在群組的 `w h` 範圍內；整組一起移動 |
| **Mark** | 畫面上給你與 agent 的標註，不屬於設計本身：`id`、`kind`（`note`：圖釘 · `area`：`w h` 的框，可加 `guide`：`thirds phi spiral diag center` · `line`：`axis` `"x"` 直線或 `"y"` 橫線）、`x y`、`text`、`color`、`size`（文字大小，省略為 11）、note 的 `w`（說明框寬度，省略則依文字寬度）、note 的 `tx ty side`（說明框與圖釘分開擺放：`tx ty` 為距圖釘的點數，框以此點置中，位於 `side` 所指的一側 `left right above below`：`-12 0 left`、`12 0 right`、`0 -14 above`、`0 14 below`；省略 side 則依 `tx ty` 較大者判斷；全部省略則在圖釘右側）、`land`、`by`（`"agent"`） |

**版型。** `"inherit": true` 的畫面會先顯示上層畫面的區塊，再疊加本身的區塊。本身區塊與上層區塊 `id` 相同時取代上層區塊；畫面僅儲存本身的區塊。

**顏色與字型。** item 使用主題名稱（`paper text dim line tile loud accent`；`ui display mono`），於「設定 → Vellum」設定，或使用任何 CSS 值。App 可在自己的 `_doc.json` 設定顏色與主題（淺色、深色或任何名稱）。可在「設定 → Vellum → Screen Colours」選擇該 App 後設定，或在編輯器的 Colours 視窗（頂列的調色盤按鈕）設定，並在其中切換主題檢查每個畫面。編輯器面板依據 Obsidian 主題，或於「設定 → Vellum → Editor Theme」使用編輯器自己的主題：預設提供 Light 與 Dark，亦可新增或複製。編輯器主題不影響任何畫面。

</details>

## <img src="assets/icons/h/keyboard.svg" width="18" height="19" alt=""> 快捷鍵

Mac 上 Ctrl 為 Cmd。多數按鍵可於 **設定 → Vellum → Keys** 更改。

<details>
<summary><b>所有快捷鍵</b><br><sub>選取、編輯、檢視與工具，各一個簡短表格</sub></summary>

| 選取 | |
| :--- | :--- |
| 點選 · <kbd>Ctrl</kbd> <kbd>Shift</kbd> 點選 | 直接選取項目（點區塊空白處或名稱標籤：選取區塊）· 選取區塊，即使點在項目上 |
| <kbd>Shift</kbd> 點選 | 將項目或區塊加入或移出選取 |
| 在空白處拖曳 · 按住 <kbd>Ctrl</kbd> | 選取框內的區塊（或框到的項目）· 一律選項目 |
| <kbd>Ctrl</kbd> <kbd>A</kbd> | 畫面上全部區塊 |
| <kbd>Esc</kbd> | 取消選取，一次退一層（不會關閉編輯器） |

| 編輯 | |
| :--- | :--- |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> 或 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | 移動 1 pt，按住 <kbd>Shift</kbd> 移動一格（<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 在各處都等同方向鍵）。在數字欄裡 <kbd>↑</kbd> <kbd>↓</kbd> 改變數字，按住 <kbd>Shift</kbd> 一次十格 |
| 拖曳時按住 <kbd>Alt</kbd> · <kbd>Shift</kbd> | 不吸附 · 維持比例 |
| <kbd>Ctrl</kbd> <kbd>D</kbd> · <kbd>Delete</kbd> | 複製 · 刪除 |
| <kbd>Ctrl</kbd> <kbd>G</kbd> · <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>G</kbd> | 將選取的項目組成群組 · 解散群組、列或欄（項目留在原位） |
| <kbd>Ctrl</kbd> <kbd>Z</kbd> · <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> | 復原 · 重做（<kbd>Ctrl</kbd> <kbd>Y</kbd> 亦可） |
| <kbd>Ctrl</kbd> <kbd>S</kbd> | 存檔 |
| 按住數字框並上下拖曳 | 調整數值（點選可輸入；<kbd>↑</kbd> <kbd>↓</kbd> 調整一步，按住 <kbd>Shift</kbd> 調整十步） |

| 檢視 | |
| :--- | :--- |
| <kbd>1</kbd> · <kbd>2</kbd> · <kbd>3</kbd> | Edit · Show · Map |
| <kbd>Q</kbd> 或 <kbd>[</kbd> · <kbd>E</kbd> 或 <kbd>]</kbd> | 畫面列表 · 設定面板 |
| <kbd>T</kbd> · <kbd>G</kbd> | 上一個 · 下一個畫面（沿畫面列表上下，Edit 與 Show 模式） |
| <kbd>F</kbd> | 符合視窗，再按一次：符合寬度，從頂端開始，適合很長的畫面（Map 中：Fit、Width、Full 依序切換） |
| 按住滑鼠中鍵拖曳 · <kbd>Ctrl</kbd> + 滾輪 | 移動視野 · 以游標為中心縮放（最大 1600 %） |
| <kbd>`</kbd> 或 <kbd>Ctrl</kbd> <kbd>.</kbd> · <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>F</kbd> | 隱藏工具列（全螢幕時：離開全螢幕） · 全螢幕（Mac 上 <kbd>Ctrl</kbd> <kbd>Cmd</kbd> <kbd>F</kbd> 也可以） |
| Show 模式下 <kbd>←</kbd> <kbd>→</kbd> | 上一個 · 下一個畫面 |
| Map 模式下方向鍵 · <kbd>Enter</kbd> | 選取同一列的相鄰畫面、上層畫面或第一個下層畫面 · 開啟該畫面 |

| 工具 | |
| :--- | :--- |
| 按住 <kbd>M</kbd> 或 <kbd>Alt</kbd> 再拖曳 | 測量框內的尺寸、間距與內距（再按 <kbd>M</kbd> 或點一下清除） |
| <kbd>N</kbd> · <kbd>Shift</kbd> <kbd>N</kbd> | 標註（點一下：註記，拖曳：區域）· 顯示 / 隱藏標註 |
| <kbd>Ctrl</kbd> <kbd>'</kbd> | 顯示 / 隱藏輔助線 |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>C</kbd> | 複製所選內容的參照，供 agent 使用 |
| <kbd>Tab</kbd> | Review：agent 的修改、mock、尚未實作的編輯。視窗中按 <kbd>A</kbd> 接受，<kbd>R</kbd> 復原 |
| 按住 <kbd>B</kbd> | agent 修改過的畫面：檢視修改前 |
</details>

## <img src="assets/icons/h/question.svg" width="13" height="19" alt=""> 常見問題

<details>
<summary><b>Vellum 是否使用網路？</b></summary>

僅在顯示 `src` 為 `https://` 網址的圖片時使用，與筆記中的網路圖片相同。Vellum 本身不發出任何請求。
</details>

<details>
<summary><b>可否用於原生 iOS 或 Android app？</b></summary>

可以，作為草稿由 agent 轉換。區塊內元件的排版方式與原生版面對應：

| Vellum | SwiftUI | Compose |
| :--- | :--- | :--- |
| 錨點（`g`） | `alignment` | `Alignment` |
| `"hug"` / `"fill"` | `.fixedSize()` / `.frame(maxWidth: .infinity)` | `wrapContentSize()` / `fillMaxWidth()` |
| `row` / `col` | `HStack` / `VStack` | `Row` / `Column` |

區塊本身於畫面上為固定位置，由 agent 轉換為 stack 與間距。
</details>

<details>
<summary><b>可否用於桌面 app 或網頁？</b></summary>

可以。將資料夾設為視窗本身的自訂尺寸並選「視窗」（`"device": "custom-1280x800-window"`，或 Device → Custom → Window；網站選 **Web page**），即為無圓角、無狀態列與安全區域的矩形。單一畫面可另設尺寸，用於對話框或較小的視窗。每個設計各自一個資料夾，手機 app 與其桌面端可並存於同一儲存庫。
</details>

<details>
<summary><b>手機上可否使用？</b></summary>

可以。編輯器以全螢幕顯示，設定收於底部面板。
</details>

<details>
<summary><b>尚未儲存的修改存放於何處？</b></summary>

存放於本機 Obsidian 該儲存庫的空間，直到存檔為止。
</details>

<details>
<summary><b>如何自行 build？</b></summary>

```sh
npm install && npm run check && npm run build
npm run install-vault -- /path/to/vault
```
</details>

## <img src="assets/icons/h/coffee.svg" width="18" height="19" alt=""> 贊助

Vellum 為免費軟體，利用空閒時間開發。如果對你有幫助，歡迎請我喝杯咖啡支持後續開發。

<a href="https://ko-fi.com/zelvet_velvet"><img src="assets/kofi-button.svg" alt="於 Ko-fi 贊助" width="236" height="44"></a>
