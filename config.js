// Where the board lives. The key below is the public, browser-safe one: it can only call the
// functions in supabase/schema.sql, which decide what each caller may see and do.
var SENDIT = {
  url: 'https://wrgjzsuqtznepddhtrhs.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndyZ2p6c3VxdHpuZXBkZGh0cmhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwODE2MjEsImV4cCI6MjExMTY1NzYyMX0.Vxt-M1VdYlNMU-XIJN_O4oE5DQQk-ENBR4S7uf4UXf4',
};
if (typeof window !== 'undefined') window.SENDIT = SENDIT;
if (typeof module !== 'undefined') module.exports = SENDIT;
