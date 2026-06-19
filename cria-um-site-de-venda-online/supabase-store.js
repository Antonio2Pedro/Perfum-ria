(function () {
  const config = window.PASSO_FINO_SUPABASE || {};
  const missingConfig =
    !config.url ||
    !config.anonKey ||
    config.url.includes("SEU-PROJETO") ||
    config.anonKey.includes("COLE_AQUI");

  const client =
    !missingConfig && window.supabase
      ? window.supabase.createClient(config.url, config.anonKey, {
          auth: {
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true,
          },
        })
      : null;

  function ensureReady() {
    if (!window.supabase) {
      throw new Error("Nao foi possivel carregar a biblioteca do Supabase.");
    }

    if (!client) {
      throw new Error("Configure o URL e a chave publica do Supabase em supabase-config.js.");
    }
  }

  function parseSupabaseError(error, fallback) {
    if (!error) return fallback;
    return error.message || fallback;
  }

  function uniqueId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function sanitizeFileName(name) {
    return name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9.]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
  }

  function makeStoragePath(folder, file) {
    const cleanName = sanitizeFileName(file.name || "ficheiro");
    return `${folder}/${Date.now()}-${uniqueId()}-${cleanName}`;
  }

  function normalizeProduct(product) {
    return {
      id: product.id,
      name: product.name,
      category: product.category,
      color: product.color,
      price: Number(product.price || 0),
      sizes: Array.isArray(product.sizes) ? product.sizes.map(Number).filter(Boolean) : [],
      stock: Number(product.stock || 0),
      available: product.available !== false,
      image: product.image_url,
      imagePath: product.image_path,
      createdAt: product.created_at,
    };
  }

  function normalizeOrder(order) {
    return {
      id: order.id,
      customer: order.customer,
      phone: order.phone,
      paymentMethod: order.payment_method || "Express",
      proofFileName: order.proof_file_name,
      proofPath: order.proof_path,
      proofUrl: "",
      total: Number(order.total || 0),
      items: Array.isArray(order.items) ? order.items : [],
      createdAt: order.created_at,
    };
  }

  async function uploadFile(bucket, folder, file) {
    ensureReady();

    const path = makeStoragePath(folder, file);
    const { error } = await client.storage.from(bucket).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || undefined,
    });

    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel enviar o ficheiro."));
    }

    return path;
  }

  async function getSignedProofUrl(path) {
    ensureReady();

    if (!path) return "";

    const { data, error } = await client.storage.from(config.proofsBucket).createSignedUrl(path, 60 * 60);
    if (error) return "";

    return data.signedUrl;
  }

  async function listProducts() {
    ensureReady();

    const { data, error } = await client.from("products").select("*").order("created_at", {
      ascending: false,
    });

    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel carregar os produtos."));
    }

    return (data || []).map(normalizeProduct);
  }

  async function createProduct(product, imageFile) {
    ensureReady();

    const imagePath = await uploadFile(config.productsBucket, "products", imageFile);
    const publicImage = client.storage.from(config.productsBucket).getPublicUrl(imagePath);

    const { data, error } = await client
      .from("products")
      .insert({
        name: product.name,
        category: product.category,
        color: product.color,
        price: product.price,
        sizes: product.sizes,
        stock: product.stock,
        available: product.available,
        image_url: publicImage.data.publicUrl,
        image_path: imagePath,
      })
      .select("*")
      .single();

    if (error) {
      await client.storage.from(config.productsBucket).remove([imagePath]);
      throw new Error(parseSupabaseError(error, "Nao foi possivel guardar o produto."));
    }

    return normalizeProduct(data);
  }

  async function deleteProduct(id) {
    ensureReady();

    const { data: product } = await client.from("products").select("image_path").eq("id", id).maybeSingle();
    const { error } = await client.from("products").delete().eq("id", id);

    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel apagar o produto."));
    }

    if (product && product.image_path) {
      await client.storage.from(config.productsBucket).remove([product.image_path]);
    }
  }

  async function clearProducts() {
    ensureReady();

    const { data } = await client.from("products").select("image_path");
    const paths = (data || []).map((item) => item.image_path).filter(Boolean);

    const { error } = await client.from("products").delete().gte("id", 0);
    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel limpar os produtos."));
    }

    if (paths.length > 0) {
      await client.storage.from(config.productsBucket).remove(paths);
    }
  }

  async function createOrder(order, proofFile) {
    ensureReady();

    const proofPath = await uploadFile(config.proofsBucket, "proofs", proofFile);

    const orderData = {
      customer: order.customer,
      phone: order.phone,
      payment_method: "Express",
      proof_file_name: proofFile.name,
      proof_path: proofPath,
      total: order.total,
      items: order.items,
    };

    const { error } = await client.from("orders").insert(orderData);

    if (error) {
      await client.storage.from(config.proofsBucket).remove([proofPath]);
      throw new Error(parseSupabaseError(error, "Nao foi possivel registar o pedido."));
    }

    return normalizeOrder(orderData);
  }

  async function listOrders() {
    ensureReady();

    const { data, error } = await client.from("orders").select("*").order("created_at", {
      ascending: false,
    });

    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel carregar os pedidos."));
    }

    const orders = (data || []).map(normalizeOrder);
    const withProofs = await Promise.all(
      orders.map(async (order) => ({
        ...order,
        proofUrl: await getSignedProofUrl(order.proofPath),
      })),
    );

    return withProofs;
  }

  async function clearOrders() {
    ensureReady();

    const { data } = await client.from("orders").select("proof_path");
    const paths = (data || []).map((item) => item.proof_path).filter(Boolean);

    const { error } = await client.from("orders").delete().gte("id", 0);
    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel limpar os pedidos."));
    }

    if (paths.length > 0) {
      await client.storage.from(config.proofsBucket).remove(paths);
    }
  }

  async function getCurrentUser() {
    ensureReady();

    const { data, error } = await client.auth.getUser();
    if (error) return null;

    return data.user;
  }

  async function isCurrentUserAdmin() {
    ensureReady();

    const user = await getCurrentUser();
    if (!user) return false;

    const { data, error } = await client
      .from("admin_profiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) return false;

    return Boolean(data);
  }

  async function requireAdmin() {
    ensureReady();

    const user = await getCurrentUser();
    if (!user) {
      const error = new Error("Entre no painel para continuar.");
      error.code = "NO_SESSION";
      throw error;
    }

    const isAdmin = await isCurrentUserAdmin();
    if (!isAdmin) {
      const error = new Error("Esta conta nao tem permissao de administrador no Supabase.");
      error.code = "NO_ADMIN";
      throw error;
    }

    return user;
  }

  async function signIn(email, password) {
    ensureReady();

    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error("Email ou senha incorretos.");
    }

    const isAdmin = await isCurrentUserAdmin();
    if (!isAdmin) {
      await client.auth.signOut();
      throw new Error("Esta conta existe, mas nao esta autorizada como administrador.");
    }
  }

  async function signOut() {
    ensureReady();
    await client.auth.signOut();
  }

  async function updateCredentials(newEmail, currentPassword, newPassword) {
    ensureReady();

    const user = await getCurrentUser();
    if (!user || !user.email) {
      throw new Error("Sessao expirada. Entre novamente.");
    }

    const { error: authError } = await client.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (authError) {
      throw new Error("A senha atual esta incorreta.");
    }

    const updates = {};
    if (newEmail && newEmail !== user.email) updates.email = newEmail;
    if (newPassword) updates.password = newPassword;

    if (Object.keys(updates).length === 0) {
      return;
    }

    const { error } = await client.auth.updateUser(updates);
    if (error) {
      throw new Error(parseSupabaseError(error, "Nao foi possivel alterar os dados de acesso."));
    }
  }

  window.PassoFinoStore = {
    isConfigured: () => Boolean(client),
    listProducts,
    createProduct,
    deleteProduct,
    clearProducts,
    createOrder,
    listOrders,
    clearOrders,
    getCurrentUser,
    requireAdmin,
    signIn,
    signOut,
    updateCredentials,
  };
})();
