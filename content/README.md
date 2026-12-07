# Contenido

El contenido vive en `content/<nivel>/<unidad>/*.yaml`, con el nivel MCER como carpeta (`A1`, `A2`, `B1` o `B2`).
Cada archivo YAML lleva una parte del paquete (personajes, palabras, frases, unidades...) y todos los de un nivel se juntan en un solo paquete.
Las referencias entre ids solo se resuelven dentro del mismo nivel.

`npm run content:build` comprueba el esquema, las referencias y el corrector, y escribe un paquete versionado por nivel en `dist/`.
Se para en la primera fase que falla y muestra el archivo y la ruta de cada error.
