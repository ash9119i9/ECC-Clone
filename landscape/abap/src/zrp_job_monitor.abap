REPORT zrp_job_monitor NO STANDARD PAGE HEADING LINE-SIZE 120.
* cancelled jobs, mailed to basis every morning
TABLES tbtco.
SELECT-OPTIONS s_date FOR tbtco-strtdate.
DATA: BEGIN OF it OCCURS 0, jobname LIKE tbtco-jobname, jobcount LIKE tbtco-jobcount, strtdate LIKE tbtco-strtdate, strttime LIKE tbtco-strttime, status LIKE tbtco-status, END OF it.
DATA: prog LIKE tbtcp-progname, n TYPE i.
START-OF-SELECTION.
  SELECT jobname jobcount strtdate strttime status FROM tbtco INTO TABLE it WHERE status = 'A' AND strtdate IN s_date.
  SORT it BY strtdate DESCENDING strttime DESCENDING jobname.
  LOOP AT it.
    SELECT SINGLE progname FROM tbtcp INTO prog WHERE jobname = it-jobname AND jobcount = it-jobcount AND stepcount = 1.
    WRITE: / it-jobname, it-strtdate, it-strttime, prog.
    n = n + 1.
  ENDLOOP.
  WRITE: / 'Cancelled', n.
