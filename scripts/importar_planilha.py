"""
Importa a planilha ACOMPANHAMENTO_GERAL_BLISS.xlsx (out/nov/dez 2026) para o banco.

Uso:
    python3 scripts/importar_planilha.py caminho/da/planilha.xlsx saida.sql

Gera um .sql com os INSERTs e imprime um relatório que compara cada total
calculado com o total que a planilha mostra. Se algo não bater, avisa.

ATENÇÃO: o .sql gerado tem nomes e salários (dado pessoal, LGPD).
Não coloque no GitHub — a pasta dados/ está no .gitignore.
"""
import datetime as dt
import re
import sys
import unicodedata
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP

import openpyxl

ANO = 2026
MESES = {10: "OUTUBRO", 11: "NOVEMBRO", 12: "DEZEMBRO"}
DIAS_SEMANA = ["SEGUNDA", "TERCA", "QUARTA", "QUINTA", "SEXTA", "SABADO", "DOMINGO"]

avisos: list[str] = []


# ---------------------------------------------------------------- utilidades
def dinheiro(v) -> Decimal:
    return Decimal(str(v)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def eh_numero(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def sem_acento(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def texto(v) -> str | None:
    if v is None or eh_numero(v):   # número solto em coluna de texto é lixo de digitação
        return None
    s = re.sub(r"\s+", " ", str(v)).strip()
    return s or None


def sql_txt(v) -> str:
    return "null" if v is None else "'" + str(v).replace("'", "''") + "'"


def sql_data(d) -> str:
    return "null" if d is None else f"'{d.isoformat()}'"


def ler_data(v, mes: int, onde: str):
    """Datas da planilha vêm como data, como texto americano (11/14/2026) ou com dia/mês trocados."""
    if v is None or not isinstance(v, (str, dt.datetime, dt.date)):
        return None
    if isinstance(v, str):
        m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", v.strip())
        if not m:
            avisos.append(f"{onde}: data ilegível '{v}' — ficou sem data")
            return None
        a, b, ano = map(int, m.groups())
        # texto vem em formato americano (mês/dia/ano)
        cand = [(ano, a, b), (ano, b, a)]
    else:
        d = v.date()
        cand = [(d.year, d.month, d.day), (d.year, d.day, d.month), (ANO, d.month, d.day)]
    validas = []
    for ano, mm, dd in cand:
        try:
            validas.append(dt.date(ano, mm, dd))
        except ValueError:
            pass
    if not validas:
        return None
    original = validas[0]
    for d in validas:
        if d.year == ANO and d.month == mes:
            if d != original:
                avisos.append(f"{onde}: data {original:%d/%m/%Y} corrigida para {d:%d/%m/%Y}")
            return d
    avisos.append(f"{onde}: data {original:%d/%m/%Y} não é deste mês — ficou sem data (vale o mês da planilha)")
    return None


def norm_nome(nome: str) -> str:
    n = re.sub(r"\(.*?\)|\*", "", nome)
    return sem_acento(n).lower().strip()


# ---------------------------------------------------------------- despesas
def ler_bloco_despesas(ws, mes, cols, tipo, total_planilha, vals_extra=None):
    """cols = (fornecedor, descricao, setor, valor, data). Blocos: cabeçalho de categoria → itens → SUBTOTAL."""
    c_forn, c_desc, c_setor, c_valor, c_data = cols
    itens, categoria, bloco = [], None, []
    pendentes: list[str] = []          # cabeçalhos seguidos sem itens (ex.: "ADMINISTRAÇÃO" → "ALIANCE")
    ultimo_fechado = None              # soma do último bloco fechado sem subtotal
    aguardando_categoria = True

    def fechar_bloco(subtotal, linha):
        nonlocal bloco, pendentes, ultimo_fechado
        if not bloco and subtotal is not None:
            if pendentes and subtotal > 0:
                # o "cabeçalho" era na verdade o item, com o valor só no subtotal
                itens.append({"competencia": dt.date(ANO, mes, 1), "tipo": tipo, "categoria": categoria or "OUTROS",
                              "fornecedor": pendentes[-1], "descricao": None, "setor": None,
                              "valor": subtotal, "data": None})
                avisos.append(f"{MESES[mes]} {tipo}: '{pendentes[-1]}' só tinha valor no subtotal (R$ {subtotal}) — importado assim")
            elif ultimo_fechado is not None and ultimo_fechado != subtotal:
                avisos.append(f"{MESES[mes]} {tipo} linha {linha}: subtotal {subtotal} ≠ soma do bloco {ultimo_fechado}")
            pendentes, ultimo_fechado = [], None
            return
        soma = sum((i["valor"] for i in bloco if i["valor"] is not None), Decimal("0"))
        sem_valor = [i for i in bloco if i["valor"] is None]
        ultimo_fechado = soma if subtotal is None else None
        pendentes = []
        if subtotal is not None and soma != subtotal:
            if len(sem_valor) == 1:
                sem_valor[0]["valor"] = subtotal - soma
                avisos.append(f"{MESES[mes]} {tipo} '{categoria}': '{sem_valor[0]['fornecedor']}' estava sem valor; "
                              f"usei R$ {subtotal - soma} para bater com o subtotal")
            else:
                avisos.append(f"{MESES[mes]} {tipo} '{categoria}' linha {linha}: soma {soma} ≠ subtotal {subtotal}")
        itens.extend(i for i in bloco if i["valor"] is not None and i["valor"] > 0)
        bloco = []

    for r in range(1, ws.max_row + 1):
        forn = ws[f"{c_forn}{r}"].value
        desc = ws[f"{c_desc}{r}"].value
        setor = ws[f"{c_setor}{r}"].value if c_setor else None
        valor = ws[f"{c_valor}{r}"].value
        if valor is None and vals_extra and eh_numero(ws[f"{vals_extra}{r}"].value):
            valor = ws[f"{vals_extra}{r}"].value  # valor digitado uma coluna ao lado
        data = ws[f"{c_data}{r}"].value
        rot = texto(forn) or ""
        rot_u = sem_acento(rot).upper()
        rotulos = " ".join(sem_acento(texto(x) or "").upper() for x in (forn, desc, setor))

        if r == 1 or (rot_u == "EMPRESA" and not eh_numero(valor)) or (texto(desc) == "PRODUTO" and not eh_numero(valor)):
            continue
        if rot_u.startswith("SUBTOTAL"):
            fechar_bloco(dinheiro(valor) if eh_numero(valor) else None, r)
            aguardando_categoria = True
            continue
        if re.search(r"\b(SUB)?TOTAL\b", rotulos):   # linha de total (às vezes o rótulo está em outra coluna)
            if bloco:
                fechar_bloco(None, r)
            continue
        if rot and desc is None and valor is None and not setor:   # cabeçalho
            if bloco:
                fechar_bloco(None, r)
                categoria, aguardando_categoria = rot, False
            elif aguardando_categoria:
                categoria, aguardando_categoria, pendentes = rot, False, []
            else:
                pendentes.append(rot)
            continue
        if eh_numero(valor):
            bloco.append({
                "competencia": dt.date(ANO, mes, 1), "tipo": tipo, "categoria": categoria or "OUTROS",
                "fornecedor": texto(forn), "descricao": texto(desc), "setor": texto(setor),
                "valor": dinheiro(valor), "data": ler_data(data, mes, f"{MESES[mes]} {tipo} linha {r}"),
            })
        elif rot and valor is None and (desc is not None or setor is not None):
            bloco.append({  # item sem valor (pode ser completado pelo subtotal)
                "competencia": dt.date(ANO, mes, 1), "tipo": tipo, "categoria": categoria or "OUTROS",
                "fornecedor": texto(forn), "descricao": texto(desc), "setor": texto(setor),
                "valor": None, "data": ler_data(data, mes, f"{MESES[mes]} {tipo} linha {r}"),
            })
    if bloco:
        fechar_bloco(None, ws.max_row)

    soma_total = sum((i["valor"] for i in itens), Decimal("0"))
    ok = "OK" if soma_total == total_planilha else "DIFERENTE"
    print(f"  {MESES[mes]:9} {tipo:8}: importado R$ {soma_total:>11} | planilha R$ {total_planilha:>11}  {ok}")
    if ok != "OK":
        avisos.append(f"{MESES[mes]} {tipo}: total importado {soma_total} ≠ planilha {total_planilha}")
    return itens


# ---------------------------------------------------------------- main
def main(xlsx, saida):
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    sql: list[str] = ["begin;"]

    # ---------- faturamento diário
    print("FATURAMENTO DIÁRIO (líquido = day use + cozinha/bar − taxa)")
    ws = wb["FATURAMENTO DIÁRIO.MENSAL"]
    blocos = {
        10: dict(dia="B", sem="C", du="D", cb="E", tx="G", total="I14"),
        11: dict(dia="L", sem="M", du="N", cb="O", tx="Q", total="S23"),
        12: dict(dia="V", sem="W", du="X", cb="Y", tx=None, total="Z25"),
    }
    for mes, c in blocos.items():
        soma = Decimal("0")
        for r in range(2, 40):
            dia = ws[f"{c['dia']}{r}"].value
            if not isinstance(dia, int):
                continue
            du = ws[f"{c['du']}{r}"].value or 0
            cb = ws[f"{c['cb']}{r}"].value or 0
            tx = (ws[f"{c['tx']}{r}"].value or 0) if c["tx"] else 0
            if not (eh_numero(du) and eh_numero(cb)) or du + cb == 0:
                continue
            data = dt.date(ANO, mes, dia)
            sem = sem_acento(str(ws[f"{c['sem']}{r}"].value or "")).upper()
            if sem and DIAS_SEMANA[data.weekday()] != sem:
                avisos.append(f"Faturamento {data:%d/%m}: planilha diz {sem}, mas é {DIAS_SEMANA[data.weekday()]}")
            obs = None
            if dinheiro(cb) >= 15000 and du < 500:
                obs = "Valor alto num dia de pouco day use (evento?). Conferir."
                avisos.append(f"Faturamento {data:%d/%m}: cozinha/bar R$ {dinheiro(cb)} com day use R$ {dinheiro(du)} — evento? conferir")
            soma += dinheiro(du) + dinheiro(cb) - dinheiro(tx)
            sql.append(
                "insert into public.faturamento_diario (data, day_use, cozinha_bar, taxa_servico, observacao) values "
                f"({sql_data(data)}, {dinheiro(du)}, {dinheiro(cb)}, {dinheiro(tx)}, {sql_txt(obs)});")
        alvo = dinheiro(ws[c["total"]].value)
        dif = abs(soma - alvo)
        status = "OK" if dif == 0 else ("OK (arredondamento de centavos)" if dif <= Decimal("0.05") else "DIFERENTE")
        print(f"  {MESES[mes]:9}: importado R$ {soma:>11} | planilha R$ {alvo:>11}  {status}")

    # ---------- outras receitas (lançadas no resumo, sem data do dia)
    receitas = [
        (dt.date(ANO, 10, 31), "passaporte", "Venda de passaporte (total do mês, importado da planilha)", 15795.95),
        (dt.date(ANO, 11, 30), "evento", "Evento extra antecipado (importado da planilha)", 41000),
        (dt.date(ANO, 11, 30), "passaporte", "Venda de passaporte (total do mês, importado da planilha)", 3177.59),
        (dt.date(ANO, 12, 1), "aluguel_salao", "Aluguel do salão (importado da planilha)", 1500),
    ]
    for d, tipo, desc, v in receitas:
        sql.append("insert into public.outras_receitas (data, tipo, descricao, valor) values "
                   f"({sql_data(d)}, '{tipo}', {sql_txt(desc)}, {dinheiro(v)});")

    # ---------- despesas
    print("DESPESAS")
    ws = wb["DESPESASGERAIS"]
    desp = []
    desp += ler_bloco_despesas(ws, 10, ("A", "B", "C", "D", "E"), "variavel", dinheiro(ws["D111"].value))
    desp += ler_bloco_despesas(ws, 11, ("G", "H", "I", "J", "K"), "variavel", dinheiro(ws["J111"].value))
    desp += ler_bloco_despesas(ws, 12, ("M", "N", None, "O", "P"), "variavel", dinheiro(ws["O111"].value))
    ws = wb["DESPESAS FIXAS"]
    desp += ler_bloco_despesas(ws, 10, ("A", "B", "C", "D", "E"), "fixa", dinheiro(ws["D16"].value))
    desp += ler_bloco_despesas(ws, 11, ("G", "H", "I", "J", "K"), "fixa", dinheiro(ws["J29"].value))
    desp += ler_bloco_despesas(ws, 12, ("M", "N", "O", "P", "Q"), "fixa", dinheiro(ws["P29"].value), vals_extra="Q")
    for d in desp:
        sql.append(
            "insert into public.despesas (competencia, data, tipo, categoria, fornecedor, descricao, setor, valor) values "
            f"({sql_data(d['competencia'])}, {sql_data(d['data'])}, '{d['tipo']}', {sql_txt(d['categoria'][:60])}, "
            f"{sql_txt(d['fornecedor'] and d['fornecedor'][:120])}, {sql_txt(d['descricao'] and d['descricao'][:200])}, "
            f"{sql_txt(d['setor'] and d['setor'][:60])}, {d['valor']});")

    # ---------- folha
    print("FOLHA")
    ws = wb["SALÁRIOS"]
    folha_cols = {
        # mes: (nome, local, funcao, valor pago, linhas, total da planilha)
        10: ("A", None, "B", "E", list(range(3, 20)) + list(range(21, 30)), dinheiro(ws["E31"].value)),  # E = pago (proporcional)
        11: ("G", "H", "I", "K", list(range(3, 20)) + list(range(21, 28)), dinheiro(ws["K29"].value)),
        12: ("M", "N", "O", "Q", list(range(3, 20)) + list(range(21, 28)), dinheiro(ws["Q29"].value)),
    }
    pessoas: dict[str, dict] = {}
    lancs = []
    for mes, (cn, cl, cf, cv, linhas, alvo) in folha_cols.items():
        soma = Decimal("0")
        for r in linhas:
            nome, valor = texto(ws[f"{cn}{r}"].value), ws[f"{cv}{r}"].value
            if not eh_numero(valor) or valor <= 0:
                continue
            funcao = texto(ws[f"{cf}{r}"].value)
            local = texto(ws[f"{cl}{r}"].value) if cl else None
            if not nome:
                nome = f"Sem nome ({funcao or 'função não informada'})"
                avisos.append(f"Folha {MESES[mes]} linha {r}: pessoa sem nome ({funcao}), R$ {dinheiro(valor)} — conferir")
            chave = norm_nome(nome)
            p = pessoas.setdefault(chave, {"nome": re.sub(r"\*", "", nome).strip(), "setor": None, "funcao": None,
                                           "salario": None, "ultimo_mes": 0})
            gratificacao = "gratifica" in sem_acento((funcao or "").lower())
            if mes >= p["ultimo_mes"] and not gratificacao:
                cheio = ws[f"D{r}"].value if mes == 10 else valor
                p.update(setor=local or p["setor"], funcao=funcao or p["funcao"],
                         salario=dinheiro(cheio if eh_numero(cheio) else valor))
            if mes > p["ultimo_mes"]:
                p["ultimo_mes"] = mes
            soma += dinheiro(valor)
            desc = " · ".join(x for x in (local, funcao) if x)
            lancs.append((mes, chave, desc, dinheiro(valor)))
        print(f"  {MESES[mes]:9}: importado R$ {soma:>11} | planilha R$ {alvo:>11}  {'OK' if soma == alvo else 'DIFERENTE'}")
        if soma != alvo:
            avisos.append(f"Folha {MESES[mes]}: soma das linhas {soma} ≠ total da planilha {alvo}")

    func_vals = ",\n".join(
        f"({sql_txt(p['nome'])}, {sql_txt(p['setor'])}, {sql_txt(p['funcao'])}, "
        f"{p['salario'] if p['salario'] is not None else 'null'}, {'true' if p['ultimo_mes'] == 12 else 'false'})"
        for p in pessoas.values())
    folha_vals = ",\n".join(
        f"(date '{ANO}-{mes:02d}-01', {sql_txt(pessoas[chave]['nome'])}, {sql_txt(desc or None)}, {valor})"
        for mes, chave, desc, valor in lancs)
    sql.append(
        "with f as (insert into public.funcionarios (nome, setor, funcao, salario_base, ativo) values\n"
        f"{func_vals}\nreturning id, nome)\n"
        "insert into public.folha (competencia, funcionario_id, descricao, salario)\n"
        "select v.competencia, f.id, v.descricao, v.salario from (values\n"
        f"{folha_vals}\n) as v (competencia, nome, descricao, salario) join f on f.nome = v.nome;")
    sql.append("commit;")

    # junta INSERTs seguidos na mesma tabela num só (arquivo menor)
    juntos: list[str] = []
    prefixo_atual = None
    for cmd in sql:
        m = re.match(r"(insert into public\.\w+ \([^)]*\) values )(\(.*\));$", cmd, re.S)
        if m and m.group(1) == prefixo_atual:
            juntos[-1] = juntos[-1][:-1] + ",\n" + m.group(2) + ";"
        else:
            juntos.append(cmd)
            prefixo_atual = m.group(1) if m else None
    with open(saida, "w", encoding="utf-8") as f:
        f.write("\n".join(juntos) + "\n")

    print(f"\nSQL gravado em {saida}")
    print(f"{len(pessoas)} funcionários, {len(lancs)} lançamentos de folha, {len(desp)} despesas")
    print("\nAVISOS (conferir com o dono):")
    for a in avisos:
        print("  •", a)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
