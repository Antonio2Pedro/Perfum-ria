# Configurar Supabase

1. Crie um projeto no Supabase.
2. Abra **SQL Editor** e execute todo o conteudo de `supabase-schema.sql`.
3. Em **Authentication > Users**, crie o usuario administrador com email e senha.
4. Copie o `User UID` desse usuario e execute no SQL Editor:

```sql
insert into public.admin_profiles (user_id)
values ('COLE_AQUI_O_ID_DO_USUARIO')
on conflict do nothing;
```

5. Em **Project Settings > API**, copie:
   - Project URL
   - anon/public key

6. Cole esses valores em `supabase-config.js`:

```js
window.PASSO_FINO_SUPABASE = {
  url: "https://seu-projeto.supabase.co",
  anonKey: "sua-chave-publica-anon",
  productsBucket: "passo-fino-products",
  proofsBucket: "passo-fino-proofs",
};
```

Depois disso:

- Produtos, imagens e estoque ficam na tabela `products` e no bucket `passo-fino-products`.
- Pedidos e comprovativos ficam na tabela `orders` e no bucket privado `passo-fino-proofs`.
- O painel usa Supabase Auth; ja nao usa usuario/senha guardados no navegador.
