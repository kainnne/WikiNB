# Kain³e AI 模型與金鑰（2026-11-25 起）

## 目前的做法

- 主要的 Kain³e AI（`/gemini/` 頁面，Worker `kainnne-gemini`）改用 OpenAI `gpt-5.4-mini`（Worker 變數 `OPENAI_MODEL`），reasoning low、每次最多 1,600 輸出 token、`store: false`。
- 回答規則與人設完全沿用 `worker/visitor-policy.js` 與 `worker/chat-policy.js`，OpenAI 與 Gemini 共用同一份提示詞，沒有改寫。
- OpenAI 失敗（網路、5xx、金鑰或額度問題）時自動改由 Gemini `gemini-3.1-flash-lite` 回答，訪客不會看到中斷。刪除 `OPENAI_API_KEY` secret 就回到原本的純 Gemini。
- 私人 AI 教學（`/api/private-study/`）同樣先走 OpenAI，失敗再用 Gemini。
- 「Codex（臨時開放）」入口（Worker `kainnne-openai`）也換成同一把金鑰與 `gpt-5.4-mini`，細節見 `openai-demo.md`。
- 模型呼叫集中在 `worker/llm.js`。

## 公開筆記檢索

訪客點選建議問題，或問題命中既有主題時，Worker 直接讀取對應的公開筆記。其他站內問題先交給 `OPENAI_SELECT_MODEL`（預設 `gpt-5.4-nano`）讀取按 slug 排序的目錄。目錄只列 slug、標題與簡述，上限 12,000 字，固定提示前綴共用快取鍵 `kaine-ai-catalog`。挑頁最多回傳四個 slug，逾時八秒、呼叫失敗或沒有有效選頁時，沿用關鍵字檢索。回答模型讀取所選筆記的相關摘錄，通常每頁最多 2,200 字，專案總覽最多 4,000 字，合計上限 9,000 字。一般自我介紹沿用原有摘錄與總長上限。

## 金鑰

- kainnne.com 專用 OpenAI 金鑰只放在本機 `~/.config/kainnne/kainnne-openai.env`（chmod 600）與兩支 Worker 的 `OPENAI_API_KEY` secret。不進 git、前端或文件。
- 設定方式：`(set -a; . ~/.config/kainnne/kainnne-openai.env; printf '%s' "$OPENAI_API_KEY") | npx wrangler secret put OPENAI_API_KEY --config <wrangler 設定>`。
- 這把金鑰只給 kainnne.com 相關服務，規則見 `/Users/kaine/CodexRules/AGENTS_Intro/05-operations/api-keys.md`。

## 追溯與用量保護

- 每次回答產生追溯碼 `KAI-XXXXXX`，回傳在 JSON 的 `trace`，錯誤訊息也會附上。
- D1 `wikinb-guest-ai` 的 `ai_logs` 表（migration `0005_ai_logs.sql`）記錄追溯碼、匿名化使用者、供應商、模型、輸入／輸出／快取 token、耗時與狀態。
- 公開聊天的挑頁與回答各記一列：回答用追溯碼 `KAI-XXXXXX`，挑頁用同一個碼加 `-S`（例如 `KAI-XXXXXX-S`），狀態帶 `select_` 前綴。不需要改 D1 結構。
- 訪客與全站每日 token 用量按每次呼叫加總：未快取輸入與輸出各計 100%，快取輸入計 10% 並逐次向上取整。例如輸入 1,000、其中 800 命中快取、輸出 50，該次計入 330 token。挑頁有回報的用量即使最後改用關鍵字檢索也計入，訪客提問次數只算一則。日誌保留原始 token 數。
- 公開聊天可直接提問，無須登入或驗證信箱。唯一會擋下過快提問的用量限制是每 4 秒一則。單則問題仍限 1,200 字，回答範圍維持 Kaine 相關主題。
- 同一網路當天第 60 則免登入提問、全站當天第 300 則免登入提問，各寄一封提醒到 `OWNER_EMAIL`。同一網路的提醒各自計算。
- token 用量達到 `DAILY_TOKEN_LIMIT`（免登入訪客共用，已登入訪客依帳號計算）或全站達到 `AI_SITE_DAY_TOKENS` 時，也寄信用量提醒，附上當天用量。所有提醒按台北日期去重，各門檻當天只通知一次，回答照常繼續。
- 查最近紀錄：`npx wrangler d1 execute wikinb-guest-ai --remote --command "SELECT * FROM ai_logs ORDER BY time DESC LIMIT 20"`。

## 成本參考

實測一則回答約 4,300 輸入 token（其中約 1,900 命中快取）與 270 輸出 token，約 US$0.003。
