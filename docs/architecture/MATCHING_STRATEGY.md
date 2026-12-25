# Matching

Política conservadora-moderada: `required` tem cobertura mínima de 50% e cobertura parcial gera aviso, não aprovação silenciosa; `preferred` eleva prioridade; `excluded` bloqueia. Para perfis frontend, títulos diretos incluem `Frontend`/`Front-end` e `UI Engineer`; títulos adjacentes (`Software Engineer`, Full Stack, Web e Design System Engineer) exigem evidência de requisitos frontend fora do título. `UI Designer` é design, não engenharia frontend. Senioridade e localização divergentes geram aviso; modelo de trabalho explicitamente incompatível rejeita. Valores desconhecidos são neutros. Regras determinísticas e interpretação IA são camadas distintas.

Títulos em português são lidos como o cargo equivalente em inglês, tanto na vaga quanto no perfil: “Desenvolvedor(a) React” vira `React Developer` (título direto); “Engenheiro(a) de Software”, “Desenvolvedor(a) de Software” e “Desenvolvedor(a) Web” viram títulos adjacentes e continuam exigindo evidência frontend na vaga; “Engenheiro(a) de IA” vira `AI Engineer`. React Native e cargos de gestão (“Gerente de Engenharia de Software”) ficam de fora.

Exclusões com regra própria (campo “Competências excluídas”):

- `Full Stack`, `Backend`, `Mobile` e `DevOps` valem para o cargo no título, não para uma menção na descrição. `Backend` também cobre títulos só com tecnologia de servidor (“Engenheiro de Software (.NET)”). Em título genérico de engenharia de software ou de IA, `Full Stack` na descrição também descarta.
- `Inglês` descarta vagas que exigem inglês intermediário ou maior, ou escritas em inglês. Inglês técnico, de leitura ou como diferencial não descarta.

Com “Só remoto elegível para o Brasil”, vagas presenciais ou híbridas em outro país também são descartadas.

# Diagnóstico administrativo

`/insights/matching` é uma superfície operacional somente para administradores. Ela descreve o resultado atual de `evaluateJob` e decisões explícitas por perfil; nunca muda limiares, pesos, elegibilidade, perfil ou decisões, e não aprende com os resultados. Um possível falso negativo precisa ter uma família de título frontend/adjacente, evidência frontend e exatamente um bloqueio duro; uma menção isolada de frontend em vaga de Sales, Support ou Design não basta.
