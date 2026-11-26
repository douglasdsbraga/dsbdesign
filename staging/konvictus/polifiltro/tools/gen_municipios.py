#!/usr/bin/env python3
"""Gera assets/data/municipios/<UF>.json (contrato C1 da cotação) para as 27 UFs.

Formato: [["Nome IBGE com acento", lat, lng], ...] ordenado em pt-BR (sem acento/caixa; desempate pelo nome).
Fonte: kelvins/municipios-brasileiros (MIT), arquivo `municipios.csv`, baixado uma vez e guardado FORA do repo.

Uso:
    python3 -I tools/gen_municipios.py /caminho/para/municipios.csv [pasta-de-saida]
Saída padrão: v1/assets/data/municipios/ (ao lado desta pasta tools/).
Valida: 27 UFs, 5.571 municípios no total (ver ESPERADO), SP 645, MG 853, MT 142. Sai com código 1 se não bater.
"""
import csv
import json
import os
import sys
import unicodedata

# Código IBGE da UF -> sigla.
UF = {
    '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
    '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL', '28': 'SE', '29': 'BA',
    '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP',
    '41': 'PR', '42': 'SC', '43': 'RS',
    '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF',
}
# 5.570 era a conta antiga (5.568 + Brasília + Fernando de Noronha). Boa Esperança do Norte (MT), criado em 2023,
# está na base e faz MT = 142 e o total = 5.571. Os dois números do pedido (5.570 e MT 142) não cabem juntos.
ESPERADO = {'total': 5571, 'SP': 645, 'MG': 853, 'MT': 142}


def chave(s):
    """Mesma normalização usada no PHP (cotacoes.php): sem acento, minúsculas."""
    return unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    csv_path = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'data', 'municipios')
    out = os.path.normpath(out)
    os.makedirs(out, exist_ok=True)

    por_uf = {s: [] for s in UF.values()}
    with open(csv_path, encoding='utf-8-sig', newline='') as f:
        for r in csv.DictReader(f):
            por_uf[UF[r['codigo_uf']]].append([r['nome'], round(float(r['latitude']), 4), round(float(r['longitude']), 4)])

    total = 0
    for uf, lista in sorted(por_uf.items()):
        lista.sort(key=lambda x: (chave(x[0]), x[0]))
        p = os.path.join(out, f'{uf}.json')
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(lista, f, ensure_ascii=False, separators=(',', ':'))
        total += len(lista)
        print(f'{uf} {len(lista):4d} municípios {os.path.getsize(p) / 1024:6.1f} KB')
    print(f'total {total} municípios em {len(por_uf)} UFs -> {out}')

    erros = []
    if total != ESPERADO['total']:
        erros.append(f'total {total} != {ESPERADO["total"]}')
    for uf in ('SP', 'MG', 'MT'):
        if len(por_uf[uf]) != ESPERADO[uf]:
            erros.append(f'{uf} {len(por_uf[uf])} != {ESPERADO[uf]}')
    if len(por_uf) != 27 or any(not v for v in por_uf.values()):
        erros.append('faltam UFs')
    if erros:
        sys.exit('ERRO: ' + '; '.join(erros))
    print('ok: contagens conferem')


if __name__ == '__main__':
    main()
