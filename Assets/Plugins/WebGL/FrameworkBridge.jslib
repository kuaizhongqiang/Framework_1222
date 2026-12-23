mergeInto(LibraryManager.library, {
  FrameworkBridgeEmit: function (utf8Json) {
    var text = UTF8ToString(utf8Json);
    var host = window.FrameworkBridge;
    if (host && typeof host.onMessage === 'function') {
      host.onMessage(text);
    }
  }
});
