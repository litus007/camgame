/* Les bafarades de fons de la pagina de descarrega, igual que al joc. */
(function () {
  var box = document.getElementById('bg-bubbles');
  if (!box) return;
  for (var i = 0; i < 14; i++) {
    var b = document.createElement('span');
    var sz = 10 + Math.random() * 36;
    b.style.left = (Math.random() * 100) + '%';
    b.style.width = b.style.height = sz.toFixed(0) + 'px';
    b.style.animationDuration = (10 + Math.random() * 14).toFixed(1) + 's';
    b.style.animationDelay = (-Math.random() * 22).toFixed(1) + 's';
    box.appendChild(b);
  }
})();
