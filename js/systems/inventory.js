/* Inventory System: hanya satu item pada satu waktu. */
(function (KD) {
  'use strict';

  KD.Inventory = function (items, events) {
    this.items = items;
    this.events = events;
    this.held = null;
  };

  KD.Inventory.prototype = {
    reset: function () { this.held = null; },

    take: function (item) {
      if (this.held || !item || item.state !== 'world') return false;
      item.state = 'held';
      item.flying = false;
      this.held = item;
      this.events.emit('item:take', { type: item.type });
      return true;
    },

    drop: function (player) {
      if (!this.held) return false;
      var it = this.held;
      this.held = null;
      this.items.drop(it, player);
      this.events.emit('item:drop', { type: it.type });
      return true;
    },

    throwItem: function (player) {
      if (!this.held) return false;
      var it = this.held;
      this.held = null;
      this.items.launch(it, player);
      this.events.emit('item:throw', { type: it.type });
      return true;
    },

    // Dipakai saat kunci dimasukkan ke gembok pintu keluar
    consume: function () {
      if (!this.held) return null;
      var it = this.held;
      it.state = 'used';
      this.held = null;
      return it;
    }
  };
})(window.KD = window.KD || {});
