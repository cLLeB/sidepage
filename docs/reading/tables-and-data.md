# Spreadsheets, data and databases

## Spreadsheets

Sidepage opens Excel (.xlsx, .xlsm, .xlsb, .xls), OpenDocument (.ods), Numbers, CSV and TSV files. Each sheet has a tab of its own.

| Control | What it does |
| --- | --- |
| **Into notes** | The sheet into your notes as a table |
| **Chart** | Draws the sheet's columns of numbers as a chart; **Chart into my notes** keeps it |
| **Pivot** | Sums the sheet up by one or two of its columns (below) |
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

## Related

- [Every other kind of file](/reading/more-kinds)
- [Edit and save files](/reading/edit-files)
