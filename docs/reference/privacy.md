# What goes online

Sidepage works offline. Your books and notes stay on your device: there is no Sidepage account and no Sidepage server, and nothing is collected about you.

A few features need the internet. They contact the services below **only when you use them**, and send only what the feature needs.

| When you use | Sidepage contacts | What is sent |
| --- | --- | --- |
| **Look up** | Free Dictionary (dictionaryapi.dev) and Wiktionary | The word |
| **Translate** | MyMemory (mymemory.translated.net) | The selected passage |
| **Spelling** | LanguageTool (languagetool.org) | The note's text |
| **Papers** | OpenAlex (openalex.org) | The paper's title or DOI, or what you searched |
| **Free PDF** from Papers | The publisher's site | A request for that PDF |
| **Read a web page** | The website you named | A request for that page |
| **Ask AI** | The AI service you connect (Google, Anthropic, OpenAI or another), with your key or through its app | Your question, the page you are on, and the parts of the book and notes the AI reads |
| **Natural voices** (first time only) | Hugging Face and jsDelivr | Nothing about you: the voice is downloaded |
| **Write it out** and **By meaning** (first time only) | Hugging Face | Nothing about you: the model is downloaded |
| **Read the text** in scans (first time only) | jsDelivr | Nothing about you: the reading engine is downloaded |
| **Podcasts**, finding a show | Apple's podcast directory (itunes.apple.com) | The name you searched |
| **Listen** to an episode, **Feeds** | The podcast's or the site's own address | A request for that feed or episode |
| **Pictures from the web** in an email, once you choose to show them | The sites the email names | Requests for those pictures |
| **Maps** | OpenStreetMap or OpenTopoMap | Requests for the map tiles of the place shown |
| **draw.io** diagrams | diagrams.net (viewer.diagrams.net) | Nothing about you: the viewer is downloaded |
| **Convert to…**, **Convert and cut**, **SQL**, PDF passwords and size, pictures from phones and Photoshop, email, fonts, diagrams, DXF, MIDI, offline libraries (first time only) | jsDelivr, unpkg | Nothing about you: the part of Sidepage that does it is downloaded, then kept |
| **Updates** | GitHub (github.com) | A check for a newer version |

Recordings you **Write out**, words you **Read** from scans, searches **By meaning**, conversions, SQL questions, PDF passwords and every file you open are processed on your device: the file, the recording, the page and your books are never sent anywhere.

## Do not send confidential text

Translate, spelling and grammar, and Ask AI send text to the services above. Do not use them on anything confidential.

## The web app

The web app at clleb.github.io is served by GitHub Pages. GitHub may keep standard server logs of visits; Sidepage itself keeps nothing.
