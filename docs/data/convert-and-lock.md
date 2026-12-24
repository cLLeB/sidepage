# Converting, packing and locking files

## The file's ⋯ menu

Every file has a **⋯** at the top of its tab, with what any file can have done to it:

| Item | What it does |
| --- | --- |
| **Print** | Prints the file as its own app would (also <kbd>Ctrl</kbd> <kbd>P</kbd>) |
| **Save a copy** | Saves the file somewhere else |
| **Share** | Sends it to another app, an email or a chat |
| **This file alone, full screen** | Only the file, on the whole screen |
| **Convert to…** | Another kind of document (below) |
| **Lock with a password** | A locked copy (below) |
| **Checksum** | A fingerprint of the file, to check it is the one you meant, or that a download is whole. Click it to copy |
| **Names kept in it** | For Word, Excel, PowerPoint and OpenDocument: who it says made it, and a copy without that (below) |
| **Show in its folder** | In the desktop app, opens the folder the file is in |

## Convert a document into another kind

For PDF, Word, OpenDocument, EPUB, Markdown, HTML, LaTeX, RTF, Typst, Jupyter and more, **⋯**, **Convert to…** makes a copy as:

**Word**, **OpenDocument**, **E-book (EPUB)**, **Markdown**, **Web page**, **PowerPoint**, **LaTeX**, **Typst**, **Rich text** or **Plain text**.

The work is done on your device by Pandoc, which is downloaded once (about 60 MB) and kept, so later conversions work offline.

For recordings, see [Convert and cut](/reading/recordings#convert-and-cut). For PDFs, see [More tools for PDFs](/reading/pdf-tools).

## Lock a file with a password

1. Open the file's **⋯** menu and click **Lock with a password**.
2. Type a password and click **Save locked copy**.

A copy ending in **.age** is saved. It opens in Sidepage, or in any [age](https://age-encryption.org) program, with the password. **Keep the password safe: a lost password cannot be recovered.** The file you locked is left as it was.

To lock a PDF so that any PDF reader asks for the password, use **Lock a PDF with a password** instead (see [More tools for PDFs](/reading/pdf-tools#passwords-and-smaller-pdfs)).

## Take your name out of a document

Word, Excel, PowerPoint and OpenDocument files keep the name of whoever wrote them, the company, the names on comments and tracked changes, and sometimes the folder they were in. Before you hand one in or publish it, open its **⋯** menu, click **Names kept in it** to see what is there, and **Save a copy without them**.

Comments and tracked changes stay, signed only **Author**. What is written on the pages, and details inside the pictures in it, are left as they are. For a photo, use the details of the [picture](/reading/pictures) itself.

## Pack files into a zip

1. Click **Keep** in the tools, then **Pack files into a zip**.
2. Pick the files (hold <kbd>Ctrl</kbd> or <kbd>Shift</kbd> to pick several).

They are saved together as one zip. Two files with the same name both go in.

## Convert many pictures

1. Click **Keep**, then **Convert pictures to JPEG** (or **to PNG**).
2. Pick the pictures.

iPhone photos (HEIC), camera RAW, Photoshop, TIFF, PNG and the rest are converted on your device. One picture comes back as itself; several come back in a zip. A file that is not a picture is left out and named in the message. JPEG has no see-through parts, so they become white; PNG keeps them.

## Check a download is whole

Some sites give a **checksum** (MD5, SHA-1, SHA-256 and others) beside a download. To check yours:

1. Open the file, then its **⋯** menu, and click **Checksum**.
2. Paste the one the site gives. Sidepage sees which kind it is and says whether it matches.

A file read where it lies on the computer, such as a film or an offline library, has no checksum here.

## See the bytes of a file

In the file's **⋯** menu, **Its bytes** shows what any file is made of, sixteen bytes to a line with the letters they stand for. Look for words, for bytes (`4D 5A`) or go to a place (`0x400`). Tap a byte to read it, and those after it, as numbers. Nothing in the file is changed.

## Convert data: JSON, YAML, TOML, XML and tables

Open the file, then its **⋯** menu, **Convert to…**, and choose **JSON**, **YAML**, **TOML**, **XML**, **Table as CSV** or **Table as Excel**. A spreadsheet can be made into any of them too, a list with one entry for each row.

When data becomes a table, the first list in it makes the rows, and what lies deeper gets a column such as **address.city**. TOML has no way to write an empty value, so those are left out.

## Letters from a list (mail merge)

1. In Word, write the letter once. Where a name or an amount goes, write the name of the list's column in braces, such as **Dear {First name}**. Letters made with Word's own **Insert Merge Field** work as they are.
2. Press <kbd>Ctrl</kbd> <kbd>K</kbd> and choose **Letters from a list**.
3. Choose the letter, then the list: any spreadsheet or CSV whose first row names its columns.
4. Look over the first letter, choose which column names the files, and click **Save the letters**.

Each person's letter is a Word document of its own, together in a zip. A name the list does not have is pointed out before you save. The letters are made on your device.

## A spreadsheet into contacts

**A spreadsheet into contacts** makes a list of people into one **.vcf** file: open it on a phone, or in Google Contacts or Outlook, and everyone is added at once. Sidepage guesses which column is the name, the phone, the email and so on from the first row; put right what it missed. To go the other way, open a .vcf file and save it as a spreadsheet.

## Labels, name badges and cards

1. Press <kbd>Ctrl</kbd> <kbd>K</kbd> and choose **Labels, badges and cards**.
2. Type what each label says. For addresses or names, click **Fill in from a list** and choose a spreadsheet whose first row names its columns; a click on a column's name puts it in. A line whose columns are empty is left out.
3. Choose the **Labels** you have: the Avery number is on their box, and other brands print it too. **Another size** takes any grid.
4. If some of the first sheet is gone, say how many under **Already used on the first sheet**.
5. Click **Save the sheets**, and print the PDF at its own size (100%).

## Related

- [Edit and save files](/reading/edit-files)
- [Back up, restore and move](/data/backup)
