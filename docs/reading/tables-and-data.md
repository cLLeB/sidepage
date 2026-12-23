# Spreadsheets, data and databases

## Spreadsheets

Sidepage opens Excel (.xlsx, .xlsm, .xlsb, .xls), OpenDocument (.ods), Numbers, CSV and TSV files. Each sheet has a tab of its own.

| Control | What it does |
| --- | --- |
| **Into notes** | The sheet into your notes as a table |
| **Chart** | Draws the sheet's columns of numbers as a chart; **Chart into my notes** keeps it |
| **Pivot** | Sums the sheet up by one or two of its columns (below) |
| **Tidy up** | Repeated rows, spaces, numbers kept as words and more, put right (below) |
| **Edit cells** | Type into the cells. Click it again (**Done editing**) when you are finished |
| **Save as** | Excel, OpenDocument, CSV or a web page. In the desktop app, **Save into** writes your changes back into the file you opened |
| **Ask with SQL** | Questions about the sheet in SQL (below) |

## Sum a sheet up

Click **Pivot** for a pivot table above the sheet. Choose what makes the rows, what makes the columns (or **nothing**), and what to show: the sum, how many, the average, the lowest or the highest. For example, a row for each subject, a column for each term, showing the average of the score. **Into notes** keeps it in your notes; **Save as CSV** saves it.

The first line of the sheet names its columns. Cells that are not numbers are left out of the sums, and the table says how many there were.

## Ask a table with SQL

**Ask with SQL** opens a box beside the sheet (under it on a phone) where you can ask questions in SQL, answered on your device in an instant, even for a file of millions of rows. The sheet is called `data`.

1. Click one of the ready questions (**First rows**, **Each column summed up**, **How many rows**, **Columns**), or type your own, such as:

   ```sql
   SELECT subject, avg(score) FROM data GROUP BY subject
   ```

2. Press <kbd>Ctrl</kbd> <kbd>Enter</kbd> or click the play button.

In the answer, click a column's name to sort by it, and type in **Filter rows** to show only matching rows. **Notes** puts the answer into your notes; **CSV** saves it.

The query engine (DuckDB) is downloaded the first time.

## Data files

**Parquet** and **JSON lines** (.jsonl, .ndjson) files open straight into the SQL box.

## SQLite databases

A database (**.sqlite**, **.sqlite3**, **.db**) opens with its tables listed under **Tables**. Click a table to see its rows; sort and filter them, or ask in SQL. If you change the database with SQL (INSERT, UPDATE, DELETE…), **Save changes** saves a copy with your changes.

## Tidy up a sheet

Click **Tidy up** above the sheet, then what it needs:

- **Remove repeated rows** keeps the first of each. **Remove empty rows and columns** takes out those with nothing in them.
- **Trim spaces** takes off spaces at the ends of cells and doubled ones between words.
- **Words into numbers** makes numbers that were kept as words count in sums, such as *1,250* or *12%*. A telephone number or a code that starts with 0 stays as it is.
- **Turn rows into columns** turns the whole sheet.
- Choose a **Column**, then **Fill the gaps from above**, or **Split it at** a comma, a space or another sign.

**Put it back** undoes each step. The file itself changes only when you save it, with **Save as**. When rows or columns move, formulas are kept as their answers.

## Compare two spreadsheets

Under **Read**, click **Compare two files** and pick two versions of a spreadsheet together. You see only the rows that differ: a changed cell with what it held before crossed out beside what it holds now, new rows in green and rows taken out in red. A row put in at the top does not make every row under it look changed. Tick **Every row** to see the whole sheet; each sheet has its tab at the foot, with a dot when something in it changed.

## Join spreadsheets

Under **Keep**, click **Join spreadsheets** and choose two or more Excel, OpenDocument or CSV files:

- **Their rows one under another** makes one long table. Columns are matched by their names, wherever each file has them, and a first column can say which file each row came from.
- **A sheet for each** puts them in one workbook, side by side as tabs.

## Related

- [Every other kind of file](/reading/more-kinds)
- [Edit and save files](/reading/edit-files)
