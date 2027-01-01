// The sample report (/see-mada/sample-report/): a real report, drawn by the same script that draws a candidate's own (report-view.js).
(function () {
  'use strict';
  var host = document.getElementById('sample-report'), src = document.getElementById('sample-report-data');
  if (!host || !src) return;
  try {
    window.MadaReport.render(JSON.parse(src.textContent), host, null, 'standard', null, null, 'advanced', false);
    if (window.MadaEvent) window.MadaEvent('sample_report_viewed', { context: 'see_mada' });
  } catch (e) {
    if (window.console) console.error('sample report', e);
    host.textContent = 'The sample could not be drawn. Reload the page to try again.';
  }
})();
