---
layout: post
title: LexBunker, a court case as a WordPress site
permalink: lexbunker
tags: [Law, WordPress]
last_modified_at: 2026-12-30
---

I built LexBunker for my own court case. It is a WordPress plugin, free and open source, for people handling their own case and for solo lawyers. It reads the PDFs downloaded from NYSCEF or PACER, in the folder they are already in, and makes every page searchable and citable, scanned pages included. The site is [lexbunker.org](https://lexbunker.org), and the source is on [GitHub](https://github.com/LexBunker/LexBunker).

Every paper in a case is a post of one type, `lexbunker_paper`, and each case is a term in one taxonomy, `lexbunker_case`. A paper carries the file's path, the document number, the filed date and who filed it in post meta, and the words of every page sit in a table of the plugin's own. The PDFs never leave the folder. Neither the post type nor the taxonomy is public or in WordPress's own REST routes, so the plugin's routes and tools are the only way in.

<figure>
  <img src="/assets/images/lexbunker-explorer.webp" alt="A made-up case in LexBunker: its fifteen papers listed by the court's document number and filed date, with the decision and order on motion open beside the list." width="2400" height="1670">
  <figcaption>A generated demo case. No real matter appears here.</figcaption>
</figure>

The front page is a file explorer, and nobody sees it without signing in. It lists a case's papers in the court's order, each with its document number and the filed date from the stamp, and opens the PDF beside the list. One search box looks through every page and opens the paper at the page it found. Words in double quotes are found as that exact phrase, across line breaks and hyphenated line ends.

Nothing on screen is a guess. A document number comes from the name the court's system gave the file, from the stamp on the page, or from a name that is the number and nothing else, and a filed date comes from the stamp only. A file with none of these is still listed, by its name.

A scanned page has no text of its own. If Tesseract is installed where WordPress runs, it reads the scan during the import, and otherwise the file explorer reads it in the browser, so there is nothing else to install. A word read wrong can be corrected under the page.

Mail comes from Apple Mail on a Mac, or from a mailbox exported from any mail program. Give an address or a whole domain, tick the messages, and those are copied in, each attached PDF becoming a paper of its own. Later mail from an address you keep is copied too, unless that is turned off. A message is then listed, searched and cited with the papers, as "Email from Jane Roe to John Public, March 10, 2031, re: Schedule".

Ten tools are registered on the Abilities API, `lexbunker/search`, `lexbunker/document` and `lexbunker/cite` among them, and served over MCP to whatever agent is already running. An agent can ask where the case stands, search it, read any page word for word, list what was filed and heard between two days, list the court's orders, get a citation written the way the court writes it, and read the mail. The tools only read. A page comes back saying whose words it holds: the court's own text, OCR's reading of a scan, or a person's correction of that reading.

The orders tool reads only what the court gave. It ties a notice of entry to an order only when the court's Document List puts both under one motion and that motion has exactly one order filed on or before the notice, and anything less certain is listed untied. It names no deadline. The days filed are the only days it gives.

Connecting an agent makes an application password that opens those tools and nothing else. The site refuses it on every other REST route and on XML-RPC, so an agent holding it cannot change the site.

While an agent reads, the mark at the top of the screen lights and a line beside it says what was read. The list keeps what was asked and the page it led to, never the words of the answer, and it stays on the site.

Most of the tools are commands too. `wp lexbunker search`, `wp lexbunker timeline` and `wp lexbunker cite` give the tools' answers in a terminal, and `wp lexbunker import` reads a folder without the browser. For an exhibit, `wp lexbunker correspondence` writes out a case's messages, each as a PDF beside the message itself, with every attached file and a list of every file's SHA-256.

The plugin has no account, analytics or crash reports, and it never calls a model. Its one request to the internet is a check with GitHub for a newer release, about every twelve hours and with no site address, and one line in `wp-config.php` turns it off. What an agent reads is another matter: a hosted agent sends it to the company that runs it.
