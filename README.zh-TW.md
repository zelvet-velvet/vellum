<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Vellum：app 畫面的草稿在輸送帶上逐塊建好，agent 放上最後一塊，成品畫面送出。草稿進，畫面出。">
</p>
<!-- nav -->
<table><tr><td width="14.29%"><a href="#-為何不用-artifact-或-canvas"><img src="assets/nav/zh-star.svg" align="middle" alt="選我！"></a></td><td width="14.29%"><a href="#-安裝"><img src="assets/nav/zh-download.svg" align="middle" alt="安裝"></a></td><td width="14.29%"><a href="#-快速開始"><img src="assets/nav/zh-play.svg" align="middle" alt="開始"></a></td><td width="14.29%"><a href="#-搭配-agent"><img src="assets/nav/zh-robot.svg" align="middle" alt="agent"></a></td><td width="14.29%"><a href="#-檔案格式"><img src="assets/nav/zh-braces.svg" align="middle" alt="格式"></a></td><td width="14.29%"><a href="#-快捷鍵"><img src="assets/nav/zh-keyboard.svg" align="middle" alt="快捷鍵"></a></td><td width="14.29%"><a href="#-常見問題"><img src="assets/nav/zh-question.svg" align="middle" alt="問答"></a></td></tr></table>
<table><tr><td width="25.00%"><a href="README.md"><img src="assets/nav/zh-lang.svg" align="middle" alt="English"></a></td><td width="25.00%"><a href="https://github.com/zelvet-velvet/vellum/releases/latest"><img src="assets/nav/zh-release.svg" align="middle" alt="最新版本"></a></td><td width="25.00%"><a href="https://obsidian.md"><img src="assets/nav/zh-obsidian.svg" align="middle" alt="Obsidian 1.6.6 以上"></a></td><td width="25.00%"><a href="LICENSE"><img src="assets/nav/zh-license.svg" align="middle" alt="MIT 授權"></a></td></tr></table>
<!-- /nav -->

在 Obsidian 中與 coding agent 一起設計 app、網站與插圖，不需其他設計工具，也不需註冊帳號。每個畫面於儲存庫中存為一個小型 JSON 檔，agent 可得知每個元件的位置，並與你修改同一批檔案。

- **不限設計類型**：手機 app、桌面視窗、網頁、Obsidian 外掛、報告與筆記插圖皆可。同一儲存庫可放多個設計，各自一個資料夾
- **指定元件提出修改**：點選 block、複製連結，告訴 agent 要改的地方，畫面隨即更新
- **由你決定**：對照 agent 修改前後的畫面，或並排比較幾個方案；按下 Accept 才算定案
- **完整流程**：Map 顯示畫面之間的連結，可與 agent 一起整理 app 的邏輯，而非只有排版

<p align="center"><img src="assets/cards/design.png" alt="Vellum 編輯器中的網站、平板 app、手機 app 與筆記插圖；名為 You 的箭頭指著手機，名為 Agent 的箭頭指著插圖"><br><sub>網站、平板 app、手機 app 與筆記插圖，皆在同一個編輯器中完成。圖中的 <b>You</b>（你）與 <b>Agent</b> 箭頭僅說明由誰操作，編輯器中不會出現。</sub></p>

<table>
  <tr>
    <td width="25%"><img src="assets/screens/debt.png" alt="Debt 畫面：尚待償還金額與翻牌數字"></td>
    <td width="25%"><img src="assets/screens/invest.png" alt="Invest 畫面：待投資現金與市場"></td>
    <td width="25%"><img src="assets/screens/log.png" alt="本月支出：剩餘可用金額與每日預算"></td>
    <td width="25%"><img src="assets/screens/goals.png" alt="Goals 畫面：各項基金與即將到期的目標"></td>
  </tr>
</table>

<p align="center"><sub>Ledgerline 的畫面。Ledgerline 是以 Obsidian 實作的記帳 app，畫面由 Vellum 與 Claude Code 協作設計，數字皆為虛構。</sub></p>

## <img src="assets/icons/h/question.svg" width="13" height="19" alt=""> 為何不用 artifact 或 canvas

**可以直接動手修改、保存並據以實作的 mockup。** Claude artifact 與 ChatGPT、Gemini 的 canvas 也能畫出 mockup；Vellum 處理的是之後的部分：親手修改、與程式碼放在一起，並與 agent 一起實作。

| | artifact 或 canvas | Vellum |
| :--- | :--- | :--- |
| <img src="assets/icons/h/copy.svg" width="12" height="13" alt=""> **修改一處** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 重新要求，或編輯 HTML | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **直接拖曳、調整樣式、輸入數值** |
| <img src="assets/icons/h/braces.svg" width="11" height="13" alt=""> **存放位置** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 對話中 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **儲存庫或專案中：每個畫面一個小檔案，可用 git 管理** |
| <img src="assets/icons/h/robot.svg" width="9" height="13" alt=""> **agent 讀回的內容** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 自己的程式碼，不含你的手動修改 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **你留下的檔案：每個區塊、位置與尺寸** |
| <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **整個 app** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 一次一頁 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **所有畫面，以 Map 串連，於真實裝置外框上** |
| <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **多個方案** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 對話中的新版本 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **與正式畫面並列的 mock，保留其一** |
| <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **agent 的下一次修改** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 直接取代頁面 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **等你確認：按住 <kbd>B</kbd>，再選 Accept 或 Revert** |
| <img src="assets/icons/h/star.svg" width="12" height="13" alt=""> **適用的 agent** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> 該對話中的那一個 | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **可讀寫檔案的任一個：Claude Code、Codex、Cursor** |

## <img src="assets/icons/h/star.svg" width="18" height="19" alt=""> 運作方式

1. **排版**：於手機外框上排版畫面，或請 agent 產生草稿
2. **存檔**：Vellum 將每個畫面存為一個小檔案，一個區塊一行，易讀且 diff 簡潔
3. **agent 讀寫**：agent 讀寫同一批檔案，並據此實作 app。agent 的修改需經你確認

顏色、字型與圖示依據 Obsidian 主題，外掛的排版結果與實際外觀一致。

### 排版

- <img src="assets/icons/h/devices.svg" width="7" height="13" alt=""> **真實機型**：iPhone 12 至 17、Pixel 8、Galaxy S24 / S25 與自訂尺寸（視窗、平板、面板），包含瀏海、安全區域，並可自訂圓角與狀態列。支援直向與橫向
- <img src="assets/icons/h/blocks.svg" width="12" height="13" alt=""> **區塊與錨點**：項目固定於區塊的某一點，保留位移，尺寸可設為 hug、固定或 fill，與原生版面相同
- <img src="assets/icons/h/magnet.svg" width="12" height="13" alt=""> **對齊吸附**：邊緣、中線、邊距、等距與等尺寸，並顯示參考線
- <img src="assets/icons/h/ruler.svg" width="12" height="13" alt=""> **測量**：按住 <kbd>M</kbd> 拖曳框選，顯示框內所有尺寸、間距與內距
- <img src="assets/icons/h/overlays.svg" width="12" height="13" alt=""> **輔助線**：格線、欄位、三分法、黃金比例與螺旋、消失點
- <img src="assets/icons/h/picture.svg" width="12" height="13" alt=""> **圖片與圖示**：圖片使用網址或儲存庫路徑，圖示使用 Lucide 名稱

<p align="center"><img src="assets/measure.gif" width="600" alt="測量：按住 M，從畫面左下外側拖曳到右上外側，顯示每個區塊與項目的尺寸、相互間距與內距"><br><sub><b>測量</b>：按住 <kbd>M</kbd> 拖曳，顯示框內所有尺寸、間距與內距</sub></p>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/overlay.png" alt="Holdings 畫面上疊著三欄格線；列表的名稱對齊第一欄，價格對齊第二欄右緣，金額對齊右側邊距"><br><sub><b>輔助線</b>：列表的名稱、價格與金額對齊三欄格線</sub></td>
    <td width="50%" align="center"><img src="assets/show.png" alt="Show 模式：單獨預覽 Holdings 畫面，兩側是切換前後畫面的箭頭"><br><sub><b>Show</b>：單獨預覽畫面，以 <kbd>←</kbd> <kbd>→</kbd> 切換；頂列的畫面名稱顯示進入的路徑</sub></td>
  </tr>
</table>

### 與 agent 協作

- <img src="assets/icons/h/copy.svg" width="12" height="13" alt=""> **Copy reference**：一鍵將所選畫面、block 或 item 複製為 `[檔案 › block (id)]`，貼給 agent 並說明要改的地方
- <img src="assets/icons/h/marks.svg" width="12" height="13" alt=""> **標註**：在畫面上加圖釘註記、命名區域與參考線，給你與 agent 溝通。agent 也能以標註回覆
- <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **確認修改**：agent 修改過的畫面標示 **From the agent**。按住 <kbd>B</kbd> 檢視修改前，再選 **Accept** 或 **Revert**；**Undo Last** 可復原上一步
- <img src="assets/icons/h/window.svg" width="12" height="13" alt=""> **Review 視窗**（<kbd>Tab</kbd>）：agent 的修改、mock 與你的編輯各一個分頁。在電腦上為獨立視窗，可移到任何位置或另一個螢幕，也可調整大小，圖釘讓它保持在編輯器前面；點 **Before** 或 **After** 可直接在畫面上檢視
- <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **Mock**：請 agent 提出兩到三個方案，保留喜歡的一個。方案與正式畫面並列，選定之前正式畫面不會變更

<p align="center"><img src="assets/cards/ask.png" alt="1：在手機畫面上選取清單；2：區塊面板的連結按鈕；3：附上連結向 agent 提出修改；右側為修改後的同一畫面"><br><sub><b>指定並提出修改</b>：<b>1</b> 點選 block，<b>2</b> 複製連結，<b>3</b> 貼給 agent 並說明要改的地方</sub></p>

<p align="center"><img src="assets/cards/review.png" alt="agent 修改過的畫面，與並列修改前後的 Review 視窗，下方為 Revert 與 Accept"><br><sub><b>Review</b>：<b>1</b> agent 修改畫面，<b>2</b> 對照修改前後，<b>3</b> 選擇 <b>Accept</b>（接受）或 <b>Revert</b>（復原）</sub></p>

<p align="center"><img src="assets/cards/mocks.png" alt="向 agent 要求三個方案，Review 視窗並列三者，已選取第一個"><br><sub><b>Mock</b>：<b>1</b> 請 agent 提出幾個方案，<b>2</b> 並排比較，<b>3</b> 告訴 agent 保留哪一個</sub></p>

<p align="center"><img src="assets/cards/file.png" alt="手機畫面上標示的三個區塊，各以箭頭連到檔案中對應的名稱、類型、位置與尺寸"><br><sub><b>一個畫面一個小檔案</b>：畫面上的每個區塊對應檔案中的幾行，你與 agent 修改同一個檔案（內容已節錄）</sub></p>

### 檢視整個 app 與變更

<p align="center"><img src="assets/cards/map.png" alt="Map：app 的三個畫面，各自的下方為其開啟的兩個畫面"><br><sub><b>Map</b>：所有畫面與進入方式一覽；點選即開啟</sub></p>

<p align="center"><img src="assets/cards/themes.png" alt="主題按鈕選取 tomato，下方為同一手機畫面的 oak、aluminium、tomato、night 與 ink 主題"><br><sub><b>主題</b>：顏色只需命名一次；切換主題，所有畫面隨之變更</sub></p>

- <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **Map 與 Show**：以樹狀檢視所有畫面，或逐一預覽，以 <kbd>←</kbd> <kbd>→</kbd> 切換
- <img src="assets/icons/h/frames.svg" width="12" height="13" alt=""> **共用版型**：多個畫面共用同一版型，各畫面僅儲存修改的部分
- <img src="assets/icons/h/window.svg" width="12" height="13" alt=""> **獨立視窗**：編輯器於獨立視窗開啟，每個設計一個視窗，頂列即視窗標題列；手機上設定收於底部面板
- <img src="assets/icons/h/palette.svg" width="13" height="13" alt=""> **主題**：每個設計可有自己的顏色與主題（淺色、深色或自訂名稱），編輯器本身也可另設主題
- <img src="assets/icons/h/download.svg" width="13" height="13" alt=""> **匯出**：將單一或多個畫面、整張 Map 匯出為 PNG（1×、2×、3×），或將設計匯出為單一 JSON 檔；可存入 vault、存至電腦或直接複製

## <img src="assets/icons/h/download.svg" width="18" height="19" alt=""> 安裝

- **[社群外掛](https://obsidian.md/plugins?id=vellum)**：於 **設定 → 第三方外掛 → 瀏覽** 搜尋 **Vellum**，安裝後啟用
- **[BRAT](https://github.com/TfTHacker/obsidian42-brat)**：新增 beta 外掛 `zelvet-velvet/vellum`
- **手動安裝**：由[最新版本](https://github.com/zelvet-velvet/vellum/releases/latest)下載 `main.js`、`manifest.json` 與 `styles.css`，放入 `<儲存庫>/.obsidian/plugins/vellum/` 後啟用 **Vellum**

## <img src="assets/icons/h/play.svg" width="14" height="19" alt=""> 快速開始

1. 點選側邊欄的 **Vellum** 圖示，編輯器開啟空白的新設計（左上角清單中的 **New Design** 可再新增，並選擇手機、平板或視窗）
2. 點選 **New Screen** 新增畫面，新增區塊並放入元件
3. 按 **Ctrl+S** 存檔

範例畫面：將 [`examples/Vellum Demo.md`](examples/Vellum%20Demo.md) 複製至儲存庫。

## <img src="assets/icons/h/robot.svg" width="13" height="19" alt=""> 搭配 agent

Vellum 為與 coding agent 協作而設計：你與 agent 修改同一批檔案。可讀寫檔案的 agent 皆可使用（Claude Code、Codex、Cursor），不需外掛 API 或伺服器。

修改是雙向的，每個方向都等另一方處理：

```mermaid
flowchart LR
    D["agent 產生畫面草稿"] --> V["你，在 Vellum 中"]
    V -- "Copy reference 或標註：<br>要改的地方" --> C["agent 修改畫面"]
    C -- "From the agent：按住 B，<br>再選 Accept 或 Revert" --> V
    V -- "你修改並儲存：<br>Not built" --> B["agent 實作 app"]
    B -- "刪除 _edited 副本" --> V
```

- **agent 修改，你確認。** 選取 block，按 **Copy reference**，說明要改的地方（或在畫面上釘註記）。agent 修改過的畫面標示 **From the agent**：按住 <kbd>B</kbd> 檢視修改前，再於畫面或 **Review**（<kbd>Tab</kbd>）選 **Accept** 或 **Revert**。
- **你修改，agent 實作。** agent 依畫面實作 app 後，在 **Review** 的 **My Edits** 開啟 **Track My Edits**。之後你親手移動、調整的畫面標示 **Not built**：在那裡按 **Copy For Agent**，貼給 agent 並說「實作」。

<p align="center"><img src="assets/agent.png" alt="1：對 Dock block 按 Copy reference，顯示提示。2：參照貼到 Claude Code 並說明要改的地方，一行回覆，下一個要求已輸入。3：手機上的 Dock，搜尋按鈕已改為實心墨色"><br><sub><b>1</b> 對 block 按 Copy reference，<b>2</b> 貼給 agent 並說明要改的地方，<b>3</b> 檔案修改後手機上的 block 隨即更新。</sub></p>

<table>
  <tr>
    <td width="36%" valign="top"><img src="assets/screens/mix.png" alt="Mix 畫面"></td>
    <td valign="top">

比例條卡片於檔案中的內容：

```json
{"name": "Mix vs your target", "kind": "card",
 "x": 16, "y": 323, "w": 396, "h": 183, "items": [
  {"type": "text", "v": "MIX VS YOUR TARGET", "size": 12},
  {"type": "text", "v": "5 WARNINGS", "dx": 286, "color": "dim"},
  {"type": "text", "v": "ETFs", "dy": 29, "size": 15},
  {"type": "rect", "dy": 54, "w": 396, "h": 16, "fill": "dim"}
]}
```

一個畫面為一個小檔案，agent 可確認每個元件的位置，並僅修改需要修改的部分。

</td>
  </tr>
</table>

以下列內容開始；[給 agent 的說明](docs/for-agents.md)列出 Vellum 支援的功能：

```text
Read github.com/zelvet-velvet/vellum/blob/main/docs/for-agents.md.
將 app 的每一頁寫為 Vellum 畫面，存於 Vellum/<app 名稱>，完成後告訴我資料夾位置。
需要多個方案時，以 Vellum 的 mock 製作，不要做成網頁。
```

<details>
<summary><b>給 agent 的說明涵蓋哪些內容</b>（<code>VELLUM.md</code>，約 450 行）</summary>

- **先設定外框**：先建立設計的資料夾、裝置與安全區域、以主題名稱定義顏色，再畫畫面
- **一個部件一個項目**：每個標籤、數值、圖示與按鈕各為一個項目，每個區塊都命名，方便選取與拖曳
- **寫入前先讀取**：每次修改前重新讀取檔案，只修改參照或標註指出的部分
- **方案以 mock 呈現**：以子畫面在 Vellum 中比較，不做成網頁
- **修改正式畫面需經確認**：舊版本存於 `_before/`，直到你選擇 Accept 或 Revert
- **你的修改等 agent 實作**：已實作成程式碼的設計中，你修改過的畫面，上次實作時的版本存於 `_edited/`，只需說「實作我在 Vellum 的修改」
- **依畫面實作**：錨點即對齊，`dx dy` 為內距，`hug` / `fill` 對應包覆與填滿；顏色與字型為 token
- **保持同步**：實作的 app 變更時，畫面一併更新

說明隨 Vellum 提供，為存放各設計的資料夾中的 `VELLUM.md`（`Vellum/VELLUM.md`，旁邊為 `Vellum/Remote/`、`Vellum/Console/`）。於尚無說明的資料夾新建設計時自動寫入；既有的設計請執行 **Vellum: Add the agent guide**。於自己的 `AGENTS.md` 或 `CLAUDE.md` 加一行指向此檔即可。Claude Code 可執行 **Add the agent guide as a Claude Code skill**（寫入 `.claude/skills/vellum/`），會自動載入。內容與目前安裝的 Vellum 版本一致，Vellum 更新時會一併重寫；自行撰寫的 `VELLUM.md` 不會被覆寫。線上版：[docs/for-agents.md](docs/for-agents.md)。
</details>

<details>
<summary><b>Mock 流程</b>：比較多個方案，保留其一</summary>

1. 請 agent 為某個畫面提出兩到三個方案，以標示 `"mock": true` 的子畫面寫入，並以 `group` 註明是哪個部分的方案（例如「Sort menu」）
2. 各處皆標示 **Mock**：Map 中為虛線外框與專屬顏色，列表中有標籤，頂列的 **N mocks to choose** 可依序開啟每個方案
3. 於 **Show** 逐一切換（<kbd>←</kbd> <kbd>→</kbd>），或於 **Review → Mocks** 並排比較，一次一組：同一畫面的排序選單與圖表可各有方案，分開比較
4. 說明要保留哪一個。agent 將其覆蓋到正式畫面（舊版本存於 `_before/`，等你選擇 **Accept**），你接受後才刪除該組的方案
</details>

<sub>[Morellonomicon](https://github.com/zelvet-velvet/Morellonomicon) 與 Ledgerline 的畫面皆以此方式與 Claude Code 協作設計。</sub>

## <img src="assets/icons/h/braces.svg" width="16" height="19" alt=""> 檔案格式

每個設計一個資料夾，每個畫面一個小檔案，各設計與 agent 說明並列。存放設計的資料夾於 **Settings → Vellum → Designs Folder** 設定（預設為 `Vellum`），側邊欄按鈕開啟的設計也在此設定：

```text
Vellum/
├─ VELLUM.md          給 agent 的說明
└─ Remote/            一個設計
   ├─ _doc.json       裝置：尺寸、安全區域、圓角、狀態列；App 的顏色；畫面順序
   ├─ Home.json       一個畫面
   ├─ Settings.json   另一個畫面
   ├─ _before/        agent 修改前的畫面，保留到你接受或復原該修改
   └─ _edited/        僅限已實作成程式碼的設計：你修改前、上次實作時的畫面，保留到 agent 實作你的修改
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

於筆記中以 `vellum` 程式碼區塊加上 `design: Remote`（設計名稱；不在設計資料夾內則用 `src: 資料夾路徑`）顯示畫面；再加一行 `screen: home`（`id` 或名稱）則只顯示該畫面，唯讀並符合筆記寬度，滑鼠移入時上方顯示工具列，可開啟編輯器或切換其他畫面（`toolbar: off` 可關閉）；`zoom: 60%` 可縮小，`zoom: fit` 可一次顯示整個畫面。加上 `mode: map` 則顯示 Map，可為整個設計，或搭配 `screen:` 只顯示該畫面所在的分支：可拖曳移動，<kbd>Ctrl</kbd> + 滾輪縮放，工具列有 **Fit**（該畫面）、**Width**（該畫面符合框寬）與 **Full**（整個分支）。點選畫面即可切換到該畫面。有 `screen:` 時以 Fit 開啟，否則為 Full，框高隨之調整；可用 `zoom:`（`fit`、`width`、`full` 或 `60%`）與 `height: 400` 變更；`lock: on`（或工具列的鎖頭）可鎖定縮放，仍可拖曳移動與點選畫面；`names: off` 可隱藏畫面名稱，`lines: off` 可隱藏連接線（工具列的眼睛可切換）。所有欄位列於下方；agent 另有[專用說明](docs/for-agents.md)。

<details>
<summary><b>欄位說明</b></summary>

| 層級 | 欄位 |
| :--- | :--- |
| **Doc** | `device`（手機的 id，或自訂尺寸 `custom-<w>x<h>`，結尾加 `-tablet`、`-window` 或 `-web` 表示平板、視窗或網頁：視窗與網頁為直角，無狀態列與安全區域）；`safe`、`safeLand`（`top bottom left right`，皆可省略）；`radius`（螢幕圓角，`0` 為直角；省略則用裝置的）；`bar`（狀態列：`style` 為 `ios`、`android` 或 `none`，`fill`、`ink`、`time`；設了 `safe.top` 時高度與其相同）；`colors`（此 App 自己的具名顏色，蓋過設定）；`themes`（具名色盤，蓋在其上，如 `light`、`dark`）與 `theme`（開啟時使用的色盤，或 `auto`：隨 Obsidian 的淺色或深色；省略則用 Obsidian 的顏色）；`build`（`true`：app 已實作成程式碼，你的修改會保留於 `_edited/` 給 agent；於 Review 設定） |
| **Page** | `id`（App 內唯一，不更改；`_doc.json` 的 `order` 依此排列）、`name`、`note`、`parent`、`link`（進入方式）、`inherit`（`true`：以上層畫面為版型）、`device`、`bg`、`mock`（待選的方案）、`group`（方案所屬的組別：同一畫面、同一組的方案並排比較）、`blocks`、`land`（橫向排版）、`marks` |
| **Block** | `id`（畫面內唯一，不更改）、`name`、`kind`（`hero nav card list tiles action float`）、`note`、`x y w h`（螢幕 pt）、`bleed`（`true`：可延伸至安全區域；整個在螢幕外的 block 為**草稿**，只在編輯器中顯示於螢幕旁，不實作）、本身外觀：`fill stroke sw r` 與 `sides`（僅部分邊的外框：`"b"`、`"tb"`…）、`lock`（`true`：照常繪製，但在螢幕上點擊會穿透至下層；由 Blocks 清單選取）、`items` |
| **所有 item** | `id`（畫面內唯一，不更改）、`type`（`text rect ellipse line img icon row col group`）、`g`（錨點：`tl t tr l c r bl b br`）、`dx dy`、`w h`（數字、`"hug"` 或 `"fill"`；`"fill"` 時 `dx` / `dy` 為兩端邊距，該方向不看錨點）、`op`、`note`、`lock`（同 block） |
| `text` | `v size wt font color ls lh upper`；`align`（`left center right`）與 `valign`（`top middle bottom`）決定文字在其 `w h` 中的位置，與錨點分開；以及本身外框：`fill stroke sw r pad`（標籤、磚塊、按鈕；設定 `h` 時文字垂直置中） |
| `rect` `ellipse` `line` | `fill stroke sw r`（`r`：單一半徑，或四個：`[tl, tr, br, bl]`）；`line` 為細長方塊，`h: 1`（或 `w: 1`），顏色取自 `fill`；加上 `from` 與 `to` 則連接兩端，粗細為 `sw`：一端可為項目或區塊的 `id`，移動時會跟著（`"phone"`，或以 `"phone:r"` 指定一側；`gap` 為留白），或區塊內的一點 `[x, y]`；兩者皆可加 `arrow`（`end start both`）、`head`（`open fill dot bar`）、`headSize` 與 `dash`（`dash dot`）|
| `img` | `src`（`https://…` 或儲存庫路徑）、`fit`（`cover` · `contain` · `fill`）、`pos`（CSS object-position）、`r` |
| `icon` | `name`（Lucide）、`color size sw` |
| `row` `col` | `items gap pad main cross`、`fill stroke sw r` |
| `group` | `items`，各自以自己的 `g dx dy` 放在群組的 `w h` 範圍內；整組一起移動 |
| **Mark** | 畫面上給你與 agent 的標註，不屬於設計本身：`id`、`kind`（`note`：圖釘 · `area`：`w h` 的框，可加 `guide`：`thirds phi spiral diag center` · `line`：`axis` `"x"` 直線或 `"y"` 橫線）、`x y`、`text`、`color`、`size`（文字大小，省略為 11）、note 的 `w`（說明框寬度，省略則依文字寬度）、note 的 `tx ty side`（說明框與圖釘分開擺放：`tx ty` 為距圖釘的點數，框以此點置中，位於 `side` 所指的一側 `left right above below`：`-12 0 left`、`12 0 right`、`0 -14 above`、`0 14 below`；省略 side 則依 `tx ty` 較大者判斷；全部省略則在圖釘右側）、`land`、`by`（`"agent"`） |

**版型。** `"inherit": true` 的畫面會先顯示上層畫面的區塊，再疊加本身的區塊。本身區塊與上層區塊 `id` 相同時取代上層區塊；畫面僅儲存本身的區塊。

**顏色與字型。** item 使用主題名稱（`paper text dim line tile loud accent`；`ui display mono`），於「設定 → Vellum」設定，或使用任何 CSS 值。App 可在自己的 `_doc.json` 設定顏色與主題（淺色、深色或任何名稱）。可在「設定 → Vellum → Screen Colours」選擇該 App 後設定，或在編輯器的 Colours 視窗（頂列的調色盤按鈕）設定，並在其中切換主題檢查每個畫面。編輯器面板依據 Obsidian 主題，或於「設定 → Vellum → Editor theme」使用編輯器自己的主題：預設提供 Light 與 Dark（Ledgerline 配色，即本頁截圖所用），亦可新增或複製。編輯器主題不影響任何畫面。

</details>

## <img src="assets/icons/h/keyboard.svg" width="18" height="19" alt=""> 快捷鍵

Mac 上 Ctrl 為 Cmd。多數按鍵可於 **設定 → Vellum → Keys** 更改。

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
| <kbd>Tab</kbd> | Review：agent 的修改、尚未實作的編輯、mock |
| 按住 <kbd>B</kbd> | agent 修改過的畫面：檢視修改前 |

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

可以。將資料夾設為視窗本身的自訂尺寸並選「視窗」（`"device": "custom-1280x800-window"`，或 Device → Custom → Window），即為無圓角、無狀態列與安全區域的矩形。單一畫面可另設尺寸，用於對話框或較小的視窗。每個設計各自一個資料夾，手機 app 與其桌面端可並存於同一儲存庫。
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
