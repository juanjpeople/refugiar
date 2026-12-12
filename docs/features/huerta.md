# Huerta y Jardín

La sección está implementada en `/huerta`. Desde el celular, abrí **Más → Huerta y Jardín**. Los chicos tienen un acceso en Inicio. La prueba de uso en el jardín queda a cargo del dueño.

## Primer recorrido

1. Arriba de todo, **Anotar siembra** pide tres cosas: qué sembraste (escribilo o elegilo de la guía), cuándo (hoy por defecto, con atajo a ayer) y dónde (un lugar existente o **+ Lugar nuevo**: maceta, cantero o en la tierra, con nombre). Un lugar nuevo se crea con medidas aproximadas (maceta 40 × 40 cm, cantero 100 × 200 cm, en la tierra 200 × 300 cm). **Más datos (optativo)** trae forma de reproducción, cantidad de plantas, sobre del banco, días a cosecha, grupo y notas. Días y grupo salen de la guía. La siembra no ocupa un lugar en el croquis: comparte todo el sector con las demás, así la misma maceta admite siembras escalonadas a medida que germinan. Desde **Editar** se puede marcar su parcela en el croquis más adelante y corregir la fecha de siembra (no puede quedar después de un registro ya cargado).
   Para un croquis a escala, **Dibujá un cantero** sigue disponible. Ahí solo se piden el tipo y el nombre. Las medidas en **cm** o **m** (con cálculo de m²), la posición, las horas de sol, el sustrato y las notas están en **Medidas y detalles (optativo)**, con valores sugeridos. Las medidas ordenan el croquis y calculan rendimiento y dosis por m².
2. En la pestaña **Especies plantadas** podés buscar y filtrar todo lo que está plantado en la casa (activos, por trasplantar, en carencia o finalizados) y saltar directo al lote correspondiente.
3. Desde el lote, **Regar hoy** guarda el evento en un toque con opción de deshacer. **Foto** abre la cámara. **Anotar trasplante** y **Cambiar etapa** registran la fecha de cada etapa (y permiten marcar la fecha de trasplante al pasar a crecimiento). En sectores de **césped**, la tarjeta ofrece acciones directas para **corte de pasto** (con altura en cm), riego, fertilización y foto sin necesidad de crear un lote.
4. Para preparar una dosis repetida, cargá un producto en **Productos y enmiendas**. Elegí el artículo de Inventario si ya existe, completá cultivo, dosis, unidad (`g/m²`, `ml/m²`, `g/L`, `ml/L`) y días de carencia (`0` para césped o enmiendas sin carencia). Al aplicar sobre un sector o parcela con dosis por m², el formulario precarga la superficie real en m² y muestra el total legible (con equivalencia en kg o L cuando supera 1.000 g/ml) y la fecha habilitada de cosecha. Cada aplicación guarda su propia dosis y carencia. Editar la ficha conserva el historial.
5. En **Biblioteca de huerta** podés buscar por síntoma o material (incluye ficha de cuidado y fertilización de césped). Las fichas incorporadas se leen sin conexión. **Guardar un artículo** conserva el título, el enlace y tus instrucciones en la casa. Podés asociar varios artículos guardados a un producto. La página original requiere conexión al abrir su enlace.
6. Desde las fichas de compost y borra o desde Productos, **Registrar preparado** permite llevar materiales y cantidades, lugar, fecha, método, estado y próxima revisión. En Productos también podés crear campos de texto o número, con unidad y tipo de evento.
7. En **Banco de semillas**, elegí compra, intercambio o cosecha propia. Vinculá el sobre al sembrar para descontar la cantidad. Si mediste germinación, guardá fecha, semillas ensayadas y germinadas. Los años de referencia son orientativos y dependen de la especie y la conservación.
8. **Comparar cosechas y catas** reúne variedad, grupo de rotación, temporada, sustrato, aplicaciones, rendimiento, cantidad de muestras y comentarios por autor.
9. **Calendario de siembra.** Elegí región y mes. **Qué sembrar en {mes}** separa siembra directa, almácigo y trasplante. Tocá un cultivo para ver su ficha. El **Calendario anual** muestra una barra de doce meses por cultivo y se puede buscar. Con **Agregar ventana de siembra local** guardás especie, variedad, meses, lugar, método y observaciones, que aparecen arriba de la guía. Las notas de la zona y las heladas medias de una estación por región siguen debajo.
10. **Hoy en la huerta** (arriba de Canteros) lista los almácigos listos para trasplantar, las cosechas estimadas de la semana, las carencias que terminan y los preparados por revisar. Cierra con lo que se siembra este mes. Si Inicio tiene guardado un pronóstico por días, avisa una posible helada (2 °C o menos) en los próximos tres días. No consulta Internet por su cuenta ni manda avisos.
11. Las siembras, los trasplantes y las cosechas estimadas aparecen en el [Calendario](calendario.md). Tocar una abre la siembra en la Huerta.

## Guía de cultivos

`src/features/garden/crops.ts` trae 35 cultivos comunes en Argentina, incluidos en la app y legibles sin conexión. Cada uno tiene nombre, sinónimos, familia botánica, estación (cálida o fresca), forma de reproducción, días a cosecha, días de almácigo, distancias entre plantas e hileras, profundidad, sol, vida de la semilla, meses de siembra directa, almácigo y trasplante, asociaciones y consejos en español e inglés.

- **De dónde salen los meses.** AMBA / Pampa húmeda sigue el planificador de ProHuerta. Patagonia y NEA se adaptan por estación del cultivo: lo cálido espera las heladas y lo fresco evita el calor fuerte. Algunos cultivos traen su ventana regional propia (arveja, haba y cebolla en Patagonia; ajo en NEA). Cuyo y NOA usan el calendario templado. La pantalla lo aclara en cada región.
- **Al crear un lote**, **Cultivo de la guía** completa especie, grupo, días y forma de reproducción. Sugiere plantas según la parcela y las distancias. Avisa si el mes no figura en la guía para esa región y si en el sector hubo la misma familia en los últimos 12 meses. Todo se puede cambiar. La especie sigue siendo texto libre.
- **En el lote** aparece la ficha resumida con consejos, distancias y asociaciones. **Ver ficha del cultivo** abre la ficha completa con el calendario de la región.
- Las asociaciones entre lotes vecinos y la vida de la semilla del banco usan la misma guía. El lote no guarda el cultivo: se reconoce por la especie escrita, así que no hizo falta cambiar el esquema local.

## De la huerta a la cocina

En **Biblioteca de huerta**, probá buscar «tuco», «pascualina» o «humita». Cada ficha reúne un uso en la cocina y cuidados para el cultivo. También podés buscar por especie, incluso sin tilde. Hay fichas de tomate, morrón, acelga, zapallo, perejil, albahaca, orégano y romero.

Antes de dibujar los lotes, buscá «asociación» para leer cómo distribuir una chacra de maíz, poroto trepador y zapallo, o un cantero de tomate, lechuga y remolacha. Al registrar dos especies de uno de esos grupos en parcelas con borde común, el croquis muestra el consejo y su fuente. Para el poroto, indicá «poroto trepador» cuando sea de enrame.

Buscá «compostera» para elegir entre balde con bandeja para balcón, dos cajones para patio o pila sobre tierra. Desde cualquiera de esas fichas, un adulto puede tocar **Registrar preparado** y llevar el seguimiento de su compost.

Las fichas de cocina tienen **Ver ficha del cultivo**, con el calendario de tu región, distancias y consejos. La ficha del cultivo, a su vez, muestra su uso en la cocina. Orégano y romero también están en la guía, así que aparecen en el calendario y al crear un lote. Cuando buscás en la Biblioteca, también aparecen los **Cultivos de la guía** que coinciden, aunque no tengan ficha de cocina.

**Registrar preparado** desde una compostera (o desde compost y borra) completa lugar, materiales, método, fecha y próxima revisión (7 días en balde o borra, 14 en cajones o pila). Todo se puede cambiar antes de guardar. Ese preparado aparece en **Hoy en la huerta** cuando se acerca la revisión.

Las fichas quedan disponibles sin conexión. Para profundizar, consultá el [manual de cultivos del INTA](https://www.argentina.gob.ar/sites/default/files/2023/08/script-tmp-manual_de_cultivos_para_la_huerta_organica_familiar_-.pdf), las [asociaciones de primavera](https://www.argentina.gob.ar/node/347616) y la [guía de compostaje doméstico](https://www.argentina.gob.ar/noticias/compost-como-transformar-residuos-organicos-en-abono).

## Arquitectura y privacidad

La ruta estática admite `?id=` para canteros y lotes. El menú, la búsqueda y el precargado del service worker incluyen la ruta. Android usa la misma sección. Dexie v20 agrega `garden` con una fila por entidad, con índices de tipo, padre y fecha. Las operaciones de Huerta viajan por el log E2EE familiar. El receptor verifica firma, rol y permisos de ayudante. El Worker usa la membresía de la casa y registra las variantes de fotos en el cupo existente. Las copias locales siguen el modelo de IndexedDB de Refugiar. La demo arranca vacía y tiene su propia base.

Fuentes de implementación: [servicio de Huerta](../../src/features/garden/service.ts), [esquema local](../../src/lib/db.ts), [transporte de fotos](../../src/lib/sync/photos.ts), [API de la casa](../../server/src/index.ts), [service worker](../../src/app/sw.js/route.ts).

## Membresía y acciones

La huerta pertenece a la casa. Cada integrante, también quien se suma mañana, ve automáticamente los canteros, notas, catas y fotos anteriores. La membresía da acceso de lectura. Los permisos determinan qué acciones se pueden realizar.

| Perfil | Acciones sobre la huerta |
| --- | --- |
| Chico | Consulta todo desde el inicio. Con permiso de ayudante puede agregar riegos y fotos propios. |
| Adulto | Registra cuidados, cosechas y catas. Edita canteros y lotes, corrige y borra registros. |
| Administrador | Habilita riegos y fotos por integrante infantil. |

El administrador elige ayudantes en la pestaña Familia. Para una cuenta infantil vinculada, cambiar ese permiso requiere conexión. Los riegos y las fotos posteriores se registran en el dispositivo incluso sin señal. Al recibir una operación, los clientes comprueban la firma, el perfil y la concesión. El Worker verifica la membresía y la habilitación de la cuenta para subir fotos. Separa los objetos del ayudante por cuenta y comprueba el resumen criptográfico para que los reintentos conserven los mismos bytes.

## Qué se conserva

| Registro | Campos y comportamiento |
| --- | --- |
| Cantero/sector y lote | Tipo de sector (cantero, césped, maceta o jardín), posición relativa, ancho y largo en cm (con carga opcional en m), sol diario, sustrato optativo y notas. Un lote puede ocupar un rectángulo dentro del sector o quedar sin ubicar (`loose`): en ese caso toma la superficie de todo el sector, no choca con otros lotes y sigue las medidas del sector si cambian. Conserva el sustrato inicial, especie, variedad, grupo de rotación, forma de reproducción, cantidad de plantas opcional, siembra, trasplante, días previstos desde la siembra, etapa y cambios de etapa fechados. Finalizar un lote libera su parcela. Las parcelas con borde común muestran la referencia de asociación disponible. |
| Cuidado, corte y aplicación | Riego (con volumen opcional), corte de pasto (con altura en cm), raleo, poda, plaga, nota, foto o aplicación. Un tratamiento al sector guarda los lotes alcanzados en esa fecha. Se necesitan producto, dosis y días de carencia de la etiqueta, con cero explícito cuando corresponda. El servicio bloquea una cosecha registrada dentro del plazo. |
| Producto, preparado y campos | El producto admite marca, artículo de Inventario, cultivo, instrucciones, g/L, ml/L, g/m² o ml/m², días de carencia, URL y artículos guardados. El preparado tiene lugar, materiales, método, estado y fecha de revisión. Los campos propios agregan mediciones o texto al tipo de evento elegido. El vínculo a Inventario identifica el insumo. Las aplicaciones conservan su cantidad en la bitácora. |
| Cosecha y cata | Cada corte registra gramos, unidades o ambos. El rendimiento divide la suma de gramos por la superficie del lote en m². Las unidades se acumulan aparte. Las catas pertenecen a una cosecha y conservan la persona, fecha, sabor, textura, aroma y comentario. |
| Banco de semillas | Un sobre guarda procedencia, año y cantidad aproximada en semillas. Cada lote lleva el sobre y la cantidad usada. El saldo se calcula desde las siembras, lo que conserva dos consumos registrados sin señal. El adulto puede corregir el recuento del sobre. |
| Referencias | Las fichas y fuentes están incluidas en la app. La guía de cultivos arma el calendario de cada región y aclara si el dato es de ProHuerta o adaptado. Las notas regionales con fuente propia se muestran debajo. Las fechas de heladas identifican estación y período analizado. |

## Fotos, mala señal y presupuesto

La cámara aplica la orientación y vuelve a dibujar los píxeles antes de guardar. Admite originales de hasta 25 MiB y reduce las dimensiones hasta obtener WebP de hasta 150 KB y miniatura de hasta 20 KB. Comprueba el contenedor y descarta EXIF y XMP. La entrada y sus dos imágenes se guardan juntas. La línea de tiempo presenta veinte registros por página. La miniatura se solicita al mostrar la entrada y la completa al abrir la foto.

La nube recibe bytes cifrados con la clave individual de cada foto. La ficha y la clave viajan en el ámbito familiar. Si se interrumpe una subida, el cliente reutiliza la confirmación de la miniatura. La foto se marca subida después de confirmar ambas variantes. Un borrado queda en la cola hasta que lo confirma la API. El teléfono que solo tiene la ficha requiere conexión una vez para descargar la imagen.

Las cuotas predeterminadas del repo son 2.000 operaciones diarias y 100 MiB de log y de fotos respectivamente por casa, compartidos entre todas las secciones. Cien fotos al máximo propuesto ocupan unos 17 MB más el cifrado. La casa conserva su modo local y su proveedor de almacenamiento. [Cuotas](../../server/src/quotas.ts) · [Almacenamiento](../../server/src/photo-storage.ts)

## Fuentes para usar en el jardín

- Siembra, asociación y vida orientativa de semillas. [Planificador de ProHuerta, La Matanza](https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf)
- Heladas meteorológicas históricas por estación. [Facultad de Agronomía de la UBA](https://heladas.agro.uba.ar/estaciones.htm)
- Compostaje doméstico y elección de materiales. [INTI, instructivo de compost](https://www.argentina.gob.ar/sites/default/files/instructivo_para_la_produccion_de_compost_domiciliario.pdf)
- Uso de la ceniza según análisis del suelo y proporción de borra en la compostera. [Universidad de Wisconsin](https://hort.extension.wisc.edu/articles/using-wood-ash-in-the-home-garden/) · [Universidad Estatal de Oregón](https://extension.oregonstate.edu/es/node/219241/printable/print)
- Observación de plagas y cuidado de césped. Cada ficha enlaza al material de extensión que respalda los indicios, la fertilización y el seguimiento. [Césped](https://extension.umn.edu/lawn-care/fertilizing-lawns) · [Babosas](https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/slugs) · [Arañuelas](https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/spider-mites)

## Prueba de aceptación en el celular

- Un integrante recién incorporado, incluido un chico, ve el croquis y las fotos anteriores. Otra casa, una sesión anónima y la demo no acceden a contenido real por enlace, búsqueda ni identificador de foto.
- Al pasar de adulto a chico en el mismo equipo, el lote sigue visible y las acciones se ajustan al perfil. Al salir de la casa se cierra la vista. Tras una baja, el servidor rechaza nuevas lecturas y envíos de esa cuenta.
- Un ayudante registra un riego y una foto propios. Se rechazan intentos de editar, borrar, sustituir objetos conocidos o asignarse otro autor tanto en API como al aplicar el cambio firmado.
- En dos equipos, registrar sin señal dos cuidados del mismo lote, reconectar a mitad de una foto y comprobar que ambos eventos y una sola foto aparecen en la línea de tiempo. Verificar el tope y la eliminación de metadatos con una imagen de prueba geolocalizada.
- En el celular, el dueño dibuja un cantero de 100 × 200 cm, crea un lote de rabanitos y registra dos cortes de 250 g sobre los mismos 2 m². Espera 500 g totales y 250 g/m². Dos personas dejan catas independientes. Cambiar después el tamaño del cantero conserva ese resultado.
