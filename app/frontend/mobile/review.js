/* The outer window controls the demo, never its size or user records. */
(() => {
  const frame = document.querySelector('#mobile-preview');
  const status = document.querySelector('#review-status');
  const controls = document.querySelectorAll('[data-command]');
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'mobile-demo-ready') {
      controls.forEach(button => button.disabled = false);
      status.textContent = '画布已锁定，所有操作都在手机内完成。';
    }
    if (event.data?.type === 'mobile-demo-busy') status.textContent = '请先保存或关闭手机内的弹窗，再使用评审按钮。';
  });
  controls.forEach(button => button.addEventListener('click', () => {
    frame.contentWindow.postMessage({type:'mobile-demo-control', command:button.dataset.command}, location.origin);
  }));
})();
