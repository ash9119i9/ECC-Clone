# Screens

A read-only browser view of a built system.

```
node cli.js screens [seed] [port]     default: ravi, 4701
node screens/check.js [seed]          opens every screen and follows its links
```

The server listens on 127.0.0.1 only and opens `systems/SEED/ecc.db` read-only. It picks up a rebuilt database by itself.
Every page has its own address, and `/api/` plus the same address gives the data as JSON (`/ME23N/4500022750`, `/api/ME23N/4500022750`).

## Where things are

| File | What it does |
| --- | --- |
| `defs/*.js` | The screens, one entry each |
| `fields.js` | Labels, code texts, and what a field points to (name and link) |
| `engine.js` | Turns a definition into filters, lists, detail pages, changes and CSV |
| `flow.js`, `mrp.js`, `home.js`, `programs.js`, `tables.js`, `search.js` | The parts that need their own code |
| `server.js`, `web/` | Server and page |

## Add a list

```js
{ code: 'ME2N', title: 'Purchase orders', area: 'Buying', table: 'EKKO', cols: 'EBELN, BSART!, BEDAT, LIFNR', filters: 'EBELN, LIFNR, BEDAT', sort: '-BEDAT' }
```

`FIELD:Label` changes the heading, `FIELD!` keeps the text of a code in the tooltip, `h.FIELD` comes from a table in `joins`.
Labels, names and links follow from the field, so most screens need nothing else.

## Add a detail page

```js
{ code: 'ME23N', title: 'Purchase order', area: 'Buying', list: 'ME2N', table: 'EKKO', key: 'EBELN',
  head: 'EBELN, BSART, LIFNR, BEDAT',
  parts: [{ title: 'Lines', table: 'EKPO', on: 'EBELN', sort: 'EBELP', cols: 'EBELP, MATNR, TXZ01, MENGE, NETPR, NETWR' }],
  changes: r => [['EINKBELEG', r.EBELN]] }
```

`on` lists the shared fields (`MATNR`, or `OBJNR=KNUMA` when the names differ). A part without rows is left out.
To make other screens link to the new page, give its number field an entry in `MEANING` in `fields.js`.

## Rules

- Table and field names come from `dictionary/tables.json`. A wrong name fails when the server starts or in `check.js`.
- Values go into SQL as parameters. Every query has a limit.
- Password fields and pay tables are never shown.
- Nothing here reads the truth or answer files.
