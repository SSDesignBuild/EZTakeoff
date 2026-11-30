'use strict';
// Stable names are required by the gate, not merely a zero Cypress exit code.
module.exports = Object.freeze({
  cypressVersion:'15.21.2',
  cases:['mobile portrait grid','mobile landscape grid','synthetic touch corner drag','desktop WebGL rendering','independent enclosure wall editors','perimeter and stair fascia finishes'],
  screenshots:['portrait','landscape','touch-drag','desktop-webgl','mixed-wall-sections','sunroom-editor','fascia-before','fascia-changed','stair-fascia-changed']
});
