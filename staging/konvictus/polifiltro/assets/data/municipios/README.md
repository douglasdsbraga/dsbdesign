# Municípios por UF (contrato C1 da cotação)

`<UF>.json` = `[["Nome IBGE com acento", lat, lng], ...]`, ordenado em pt-BR, 27 UFs, 5.571 municípios.
Usado pela cotação para achar a unidade mais próxima (JS no navegador e PHP no servidor).

- **Fonte:** [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros), arquivo `csv/municipios.csv` (derivado do IBGE; coordenada da sede do município).
- **Licença:** MIT, Copyright (c) 2016 Kelvin S. do Prado. Atribuição mantida aqui.
- **Gerado por:** `tools/gen_municipios.py <municipios.csv>` (sha256 do CSV usado em 26/11/2026: `22bd03d004361329f69ddfa3f6c99cd53012aa53972a172e10b141288ad0b1fe`).
- **Contagem:** 5.571 inclui Boa Esperança do Norte (MT, criado em 2023): SP 645, MG 853, MT 142.
- Não editar à mão: regenere pelo script. O tema WP serve uma cópia em `theme/assets/data/municipios/`.
