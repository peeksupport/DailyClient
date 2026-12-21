# Sistema de diseño
Tokens en `src/renderer/src/styles/tokens.css` (única fuente de verdad); estilos en `app.css`.
**Color:** fondo `#0a0e13`, superficies `#141b24/#1a232f/#222d3b`, borde `#26323f`, acento `#1d8fe8` (el azul del icono), éxito/aviso/peligro `#3fb97c/#e5a935/#e5534b`.
**Tipografía:** Poppins 400/500/600/700; títulos de hero 64px/700. **Radios:** 6/10/14/20. **Espaciado:** 4/8/12/16/24/32/48. **Movimiento:** 120/220 ms, `cubic-bezier(.2,.7,.2,1)`; clase `.no-anim` lo apaga todo (y `prefers-reduced-motion`).
**Una sola escena memorable:** el hero (título grande + degradado por instancia o imagen propia); el resto es sobrio.
**Componentes:** Botón (primary/ghost/danger, sm/square; estados hover/active/disabled), Switch, Segmentado, Campo/Input/Select/Textarea, Modal con pestañas, Toast, Popover de actividad, Tarjeta de instancia, Resultado, Barra de progreso, Banner. Todos con foco visible y `aria-*`.
**Redacción:** español, frase en minúscula, verbos claros ("Lanzar", "Reparar y jugar"); los errores explican qué pasó y cómo arreglarlo.
