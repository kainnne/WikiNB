---
title: AirLock 地端語音接待與進場查核系統
description: 哲威揚的 AirLock 在自有 NVIDIA GB10 主機上接待訪客並協助查核，最終進場決定由現場人員負責。
type: note
status: active
tags:
  - AirLock
  - 哲威揚科技
  - 語音接待
  - 進場查核
  - 邊緣 AI
  - NVIDIA GB10
date: 2026-12-09
---

# AirLock 地端語音接待與進場查核系統

AirLock 是哲威揚科技的地端語音接待與進場查核系統，獲 **2026 Agentic AI on the Edge Hackathon 新北特別獎**。它針對半導體廠區等需要持續查核訪客的出入口，把接待、辨識、聯繫受訪者和進場審核串成一個流程。官網作品介紹 https://zwy.tw

## 一位訪客到場時會發生什麼

訪客可以直接說明來意。AirLock 處理語音，也能透過電腦視覺比對身形、穿著等外觀線索。場域可依隱私需求決定是否啟用臉部辨識。系統協助聯繫受訪者，將查核依據交給現場人員。遇到未登記訪客也交由人員處理，最後由人決定是否開門。

## 為什麼在現場運算

AirLock 跑在哲威揚自有的 NVIDIA GB10 地端主機，接待與查核可以離線運作。為了讓對話接得上，系統先嘗試快速比對和近音確認，有需要才交給語言模型、AI Agent 或現場人員。這樣能把運算留給真正需要判斷的情況，也讓人保有審核權。

想看同一團隊把地端算力用在哪些其他任務，可讀 [[Projects/Products/zwy-compute-platform]]。團隊分工與合作窗口見 [[Projects/Products/zwy-tech]]。
