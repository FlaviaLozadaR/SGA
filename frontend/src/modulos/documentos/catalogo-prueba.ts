import type { Campo, TipoDocumental } from '@/modelo'

/**
 * Tipos de prueba con el formato del catálogo anterior (boletín de medición, libro contable y factura). Sirven para
 * probar las reglas del formulario con datos fijos (GES, número de boletín, listas, números…) sin depender de que
 * el catálogo real del SGA se vaya completando.
 */
export const TIPOS_DE_PRUEBA = [
  {
    "id": "td-bm",
    "nombre": "Boletín de medición",
    "clase": "fiscalizacion",
    "gerenciaIds": [
      "g-peb"
    ],
    "camposBase": [
      {
        "campo": "numeroBoletin",
        "obligatorio": true,
        "identificador": true
      },
      {
        "campo": "numeroPedido",
        "obligatorio": true,
        "identificador": true
      },
      {
        "campo": "detalleBoletin",
        "obligatorio": false,
        "identificador": false
      },
      {
        "campo": "ges",
        "obligatorio": false,
        "identificador": false
      },
      {
        "campo": "contratoMarco",
        "obligatorio": false,
        "identificador": false
      },
      {
        "campo": "proveedorId",
        "obligatorio": true,
        "identificador": false
      },
      {
        "campo": "fechaInicio",
        "obligatorio": false,
        "identificador": false
      },
      {
        "campo": "fechaFinal",
        "obligatorio": false,
        "identificador": false
      }
    ],
    "campos": [
      {
        "campoId": "c-periodo",
        "orden": 1,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": false
      },
      {
        "campoId": "c-fiscalizador",
        "orden": 2,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": false
      },
      {
        "campoId": "c-monto",
        "orden": 3,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": false
      },
      {
        "campoId": "c-moneda",
        "orden": 4,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": false
      },
      {
        "campoId": "c-hes",
        "orden": 5,
        "obligatorio": false,
        "cargaMasiva": true,
        "identificador": false
      }
    ]
  },
  {
    "id": "td-factura",
    "nombre": "Factura de proveedor",
    "clase": "fiscalizacion",
    "gerenciaIds": [
      "g-peb"
    ],
    "camposBase": [
      {
        "campo": "numeroPedido",
        "obligatorio": false,
        "identificador": false
      },
      {
        "campo": "proveedorId",
        "obligatorio": true,
        "identificador": true
      },
      {
        "campo": "fechaInicio",
        "obligatorio": false,
        "identificador": false
      }
    ],
    "campos": [
      {
        "campoId": "c-factura",
        "orden": 1,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": true
      },
      {
        "campoId": "c-monto",
        "orden": 2,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": false
      },
      {
        "campoId": "c-moneda",
        "orden": 3,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": false
      }
    ]
  },
  {
    "id": "td-libro",
    "nombre": "Libro contable",
    "clase": null,
    "gerenciaIds": [
      "g-peb"
    ],
    "camposBase": [],
    "campos": [
      {
        "campoId": "c-volumen",
        "orden": 1,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": true
      },
      {
        "campoId": "c-sociedad",
        "orden": 2,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": true
      },
      {
        "campoId": "c-ejercicio",
        "orden": 3,
        "obligatorio": true,
        "cargaMasiva": true,
        "identificador": true
      }
    ]
  }
] as unknown as TipoDocumental[]

export const CAMPOS_DE_PRUEBA = [
  {
    "id": "c-periodo",
    "nombre": "Periodo medido",
    "tipoDato": "T",
    "catalogoId": "cat-fiscalizaci-n"
  },
  {
    "id": "c-fiscalizador",
    "nombre": "Fiscalizador",
    "tipoDato": "T",
    "catalogoId": "cat-fiscalizaci-n"
  },
  {
    "id": "c-monto",
    "nombre": "Monto",
    "tipoDato": "N",
    "catalogoId": "cat-financiero"
  },
  {
    "id": "c-moneda",
    "nombre": "Moneda",
    "tipoDato": "L",
    "catalogoId": "cat-financiero",
    "opciones": [
      "BOB",
      "USD"
    ]
  },
  {
    "id": "c-factura",
    "nombre": "Número de factura",
    "tipoDato": "T",
    "catalogoId": "cat-financiero"
  },
  {
    "id": "c-lugar",
    "nombre": "Lugar de trabajo",
    "tipoDato": "T",
    "catalogoId": "cat-operaciones"
  },
  {
    "id": "c-objeto",
    "nombre": "Objeto del contrato",
    "tipoDato": "T",
    "catalogoId": "cat-contratos"
  },
  {
    "id": "c-vigente",
    "nombre": "Vigente",
    "tipoDato": "C",
    "catalogoId": "cat-contratos"
  },
  {
    "id": "c-numero-adenda",
    "nombre": "Número de adenda",
    "tipoDato": "N",
    "catalogoId": "cat-contratos"
  },
  {
    "id": "c-volumen",
    "nombre": "Volumen / tomo",
    "tipoDato": "T",
    "catalogoId": "cat-contabilidad"
  },
  {
    "id": "c-sociedad",
    "nombre": "Sociedad",
    "tipoDato": "L",
    "catalogoId": "cat-contabilidad",
    "opciones": [
      "Sociedad A",
      "Sociedad B"
    ]
  },
  {
    "id": "c-ejercicio",
    "nombre": "Ejercicio",
    "tipoDato": "N",
    "catalogoId": "cat-contabilidad"
  },
  {
    "id": "c-hes",
    "nombre": "Número de HES",
    "tipoDato": "T",
    "catalogoId": "cat-fiscalizaci-n"
  },
  {
    "id": "c-ficha",
    "nombre": "Número de ficha",
    "tipoDato": "T",
    "catalogoId": "cat-personal"
  },
  {
    "id": "c-fecha-ingreso",
    "nombre": "Fecha de ingreso",
    "tipoDato": "F",
    "catalogoId": "cat-personal"
  }
] as unknown as Campo[]
