-- Migration number: 0007
-- Retire the old "名场面" tag vocabulary and move existing event tags to the
-- current 难绷 / 感动 labels.

UPDATE moment_entries
   SET tag = '难绷'
 WHERE tag IN ('名场面', '笑死', '离谱');

UPDATE moment_entries
   SET tag = '感动'
 WHERE tag = '温柔';

UPDATE moment_submissions
   SET tag = '难绷'
 WHERE tag IN ('名场面', '笑死', '离谱');

UPDATE moment_submissions
   SET tag = '感动'
 WHERE tag = '温柔';
