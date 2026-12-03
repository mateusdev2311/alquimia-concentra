-- Produto escolhido pela farmácia para cada nome lido na receita (aprendido nos orçamentos enviados, 03/12/2026).
CREATE TABLE "casamentos_aprendidos" (
    "chave" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "vezes" INTEGER NOT NULL DEFAULT 1,
    "ultimo_uso" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "casamentos_aprendidos_pkey" PRIMARY KEY ("chave","codigo")
);
