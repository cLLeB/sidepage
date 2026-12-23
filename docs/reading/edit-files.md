# Edit and save files

You can change text, Markdown, web pages, code, LaTeX and spreadsheet cells right in Sidepage.

## Edit a text, Markdown or code file

1. Click **Edit** in the file's bar.
2. Change the text. The words, lines and characters are counted at the top.
3. Click **Save** (or press <kbd>Ctrl</kbd> <kbd>S</kbd>), then **Done**.

While you edit:

- **Find** (or <kbd>Ctrl</kbd> <kbd>F</kbd>) finds words, and **Replace all** replaces them.
- **Lines** sorts the lines (A to Z or Z to A, with numbers in their order), puts the last first, removes repeats and empty lines, trims the ends, or changes the case. It works on the lines you picked, or on all of them. <kbd>Ctrl</kbd> <kbd>Z</kbd> undoes it.
- <kbd>Tab</kbd> indents.
- A **Markdown** file shows itself as it will look, beside the text as you type. On a phone, **Preview** switches between the text and how it will look.

The same **Edit** is in LaTeX files (they are typeset again when you click **Done**). For spreadsheets, see [Edit cells](/reading/tables-and-data#spreadsheets).

## Where your changes are saved

- **In the desktop app** (Windows, Mac, Linux), **Save** writes your changes back into the file you opened, as a text editor does. The file is written safely: if anything goes wrong halfway, the old file is left as it was.
- **In the web app and on a phone**, **Save** saves a copy, as the browser or the phone does not let an app change the file where it is.
- **A file that came from somewhere else** (out of an archive, attached to an email, from the web) is always saved as a copy, never over a file of the same name on your computer.

The file's **⋯** menu says which: **Edits are saved back into this file when you press Save**, or **Opened in Sidepage; the file itself is never changed**.

## Find the file on your computer

In the desktop app, the file's **⋯** menu has **Show in its folder**.

## Files from older programs and other countries

Sidepage finds out how a text file writes its letters (UTF-8, UTF-16, the older Windows ways, Japanese, Chinese, Korean and more), so accents come out right. If some letters still look wrong, open **Read as** in the file's bar and choose another way.

When you edit, the foot of the editor shows how the file is written and how its lines end (**LF** or **CRLF**). Both are kept when you save. To change one, choose another there, then save. If you type a letter the old way does not have, Sidepage says so before saving, and offers UTF-8.

## Base64, web addresses, HTML and JSON

In the editor, click **Lines**, then **Write it another way**: what you picked, or all of the file if nothing is picked, is written in **Base64**, for a **web address**, for **HTML** or as a **JSON string**, or read back out of one. A sign-in token (JWT) read out of Base64 shows its two parts. <kbd>Ctrl</kbd> <kbd>Z</kbd> undoes it.

## Related

- [Converting, packing and locking files](/data/convert-and-lock)
- [Spreadsheets, data and databases](/reading/tables-and-data)
