// HM shop - frontend code
// Talks to the /api/* routes (products, auth, cart, orders)

// short helper so I don't have to write document.querySelector every time
function $(selector) {
  return document.querySelector(selector);
}

// everything the page needs to remember
var state = {
  user: null,       // logged in user (null if nobody is logged in)
  products: [],
  cart: [],
  category: 'All',
  authMode: 'signin'
};

var toastTimer;

function rs(n) {
  return 'Rs ' + Number(n).toLocaleString('en-PK');
}

// stops users from putting html into names/descriptions
function esc(text) {
  var map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
    return map[c];
  });
}

function toast(message) {
  var t = $('#toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    t.classList.remove('show');
  }, 2500);
}

// one function for all the fetch calls to the backend
async function api(path, method, body) {
  method = method || 'GET';
  var headers = { 'Content-Type': 'application/json' };
  var token = localStorage.getItem('hm_token');
  if (token) {
    headers['Authorization'] = 'Bearer ' + token;
  }

  var res = await fetch('/api/' + path, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined
  });
  var data = await res.json().catch(function () { return {}; });

  if (!res.ok) {
    throw new Error(data.error || 'Something went wrong');
  }
  return data;
}

// wraps a click handler so errors show up as a toast instead of breaking the page
function safe(fn) {
  return async function (e) {
    try {
      await fn(e);
    } catch (err) {
      toast(err.message);
    }
  };
}


/* ---------- products ---------- */

async function loadProducts() {
  state.products = await api('products');
  showProducts();
}

function showProducts() {
  // category buttons
  var cats = ['All'];
  state.products.forEach(function (p) {
    if (cats.indexOf(p.category) === -1) cats.push(p.category);
  });
  $('#cats').innerHTML = cats.map(function (c) {
    var on = c === state.category ? 'on' : '';
    return '<button class="' + on + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
  }).join('');

  // filter by category and search box
  var search = $('#q').value.toLowerCase();
  var list = state.products.filter(function (p) {
    var inCategory = state.category === 'All' || p.category === state.category;
    var matches = (p.name + ' ' + p.description).toLowerCase().indexOf(search) !== -1;
    return inCategory && matches;
  });

  if (list.length === 0) {
    $('#grid').innerHTML = '<p class="empty">No products found.</p>';
    return;
  }

  $('#grid').innerHTML = list.map(function (p) {
    var picture;
    if (p.image) {
      picture = '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '">';
    } else {
      picture = '<div class="noimg" style="background-color:' + esc(p.color) + '">' + esc(p.name[0]) + '</div>';
    }
    var soldOut = p.stock < 1;
    var lowStock = p.stock > 0 && p.stock <= 5;

    return '<article class="card">' + picture +
      '<div class="body">' +
        '<span class="cat">' + esc(p.category) + '</span>' +
        '<h3>' + esc(p.name) + '</h3>' +
        '<p>' + esc(p.description) + '</p>' +
        '<div class="buy">' +
          '<span class="price">' + rs(p.price) + '</span>' +
          '<button class="primary" data-add="' + p._id + '"' + (soldOut ? ' disabled' : '') + '>' +
            (soldOut ? 'Sold out' : 'Add to cart') + '</button>' +
        '</div>' +
        (lowStock ? '<span class="low">Only ' + p.stock + ' left</span>' : '') +
      '</div></article>';
  }).join('');
}

$('#cats').onclick = function (e) {
  if (e.target.dataset.cat) {
    state.category = e.target.dataset.cat;
    showProducts();
  }
};

$('#q').oninput = showProducts;

$('#grid').onclick = safe(async function (e) {
  var id = e.target.dataset.add;
  if (!id) return;
  if (!state.user) {
    toast('Please sign in first');
    openAuth('signin');
    return;
  }
  state.cart = await api('cart', 'POST', { productId: id, qty: 1 });
  showCartCount();
  toast('Added to cart');
});


/* ---------- sign in / sign up ---------- */

function setUser(user) {
  state.user = user;
  if (user) {
    $('#btnAuth').textContent = 'Log out (' + user.name.split(' ')[0] + ')';
  } else {
    $('#btnAuth').textContent = 'Sign in';
  }
  $('#btnOrders').hidden = !user;
  $('#btnManage').hidden = !(user && user.role === 'admin');
  $('#btnOrders').textContent = (user && user.role === 'admin') ? 'All orders' : 'My orders';
}

function openAuth(mode) {
  state.authMode = mode;
  var signup = mode === 'signup';
  $('#authTitle').textContent = signup ? 'Create account' : 'Sign in';
  $('#authGo').textContent = signup ? 'Sign up' : 'Sign in';
  $('#authSwap').textContent = signup ? 'Already have an account? Sign in' : 'New here? Make an account';
  $('#nameRow').hidden = !signup;
  $('#authErr').textContent = '';
  $('#authDlg').showModal();
}

$('#authSwap').onclick = function () {
  openAuth(state.authMode === 'signin' ? 'signup' : 'signin');
};

$('#btnAuth').onclick = function () {
  if (!state.user) {
    openAuth('signin');
    return;
  }
  // log out
  localStorage.removeItem('hm_token');
  setUser(null);
  state.cart = [];
  showCartCount();
  toast('Logged out');
};

$('#authForm').onsubmit = async function (e) {
  e.preventDefault();
  var action = state.authMode === 'signup' ? 'signup' : 'login';
  try {
    var data = await api('auth?action=' + action, 'POST', Object.fromEntries(new FormData(e.target)));
    localStorage.setItem('hm_token', data.token);
    setUser(data.user);
    $('#authDlg').close();
    e.target.reset();
    state.cart = await api('cart');
    showCartCount();
    toast('Welcome, ' + data.user.name.split(' ')[0]);
  } catch (err) {
    $('#authErr').textContent = err.message;
  }
};


/* ---------- cart ---------- */

function showCartCount() {
  var count = 0;
  state.cart.forEach(function (item) { count += item.qty; });
  $('#cartCount').textContent = count;
}

function showCart() {
  var total = 0;
  state.cart.forEach(function (item) { total += item.price * item.qty; });

  if (state.cart.length === 0) {
    $('#cartBody').innerHTML = '<p class="empty">Your cart is empty.</p>';
    $('#checkoutForm').hidden = true;
    return;
  }

  $('#cartBody').innerHTML = state.cart.map(function (i) {
    return '<div class="line">' +
      '<strong>' + esc(i.name) + '</strong><span>' + rs(i.price * i.qty) + '</span>' +
      '<div class="qty">' +
        '<button data-dec="' + i.productId + '">-</button>' +
        '<span>' + i.qty + '</span>' +
        '<button data-inc="' + i.productId + '">+</button>' +
      '</div>' +
      '<button class="link" data-rm="' + i.productId + '">Remove</button>' +
    '</div>';
  }).join('') + '<div class="total"><span>Total</span><span>' + rs(total) + '</span></div>';

  $('#checkoutForm').hidden = false;
}

$('#btnCart').onclick = safe(async function () {
  if (!state.user) {
    toast('Please sign in to see your cart');
    openAuth('signin');
    return;
  }
  state.cart = await api('cart');
  showCart();
  showCartCount();
  $('#coErr').textContent = '';
  $('#cartDlg').showModal();
});

$('#cartBody').onclick = safe(async function (e) {
  var d = e.target.dataset;
  var id = d.inc || d.dec || d.rm;
  if (!id) return;

  var line = state.cart.find(function (i) { return i.productId === id; });

  if (d.rm) {
    state.cart = await api('cart?productId=' + id, 'DELETE');
  } else if (d.inc) {
    state.cart = await api('cart', 'PUT', { productId: id, qty: line.qty + 1 });
  } else if (d.dec) {
    if (line.qty > 1) {
      state.cart = await api('cart', 'PUT', { productId: id, qty: line.qty - 1 });
    } else {
      state.cart = await api('cart?productId=' + id, 'DELETE');
    }
  }
  showCart();
  showCartCount();
});

$('#checkoutForm').onsubmit = async function (e) {
  e.preventDefault();
  try {
    await api('orders', 'POST', Object.fromEntries(new FormData(e.target)));
    state.cart = [];
    showCart();
    showCartCount();
    e.target.reset();
    $('#cartDlg').close();
    toast('Order placed. Thank you!');
    loadProducts(); // stock changed, so reload
  } catch (err) {
    $('#coErr').textContent = err.message;
  }
};


/* ---------- orders ---------- */

var STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

async function showOrders() {
  var isAdmin = state.user.role === 'admin';
  var orders = await api('orders');
  $('#ordersTitle').textContent = isAdmin ? 'All orders' : 'Your orders';

  if (orders.length === 0) {
    $('#ordersBody').innerHTML = '<p class="empty">No orders yet.</p>';
    return;
  }

  $('#ordersBody').innerHTML = orders.map(function (o) {
    var date = new Date(o.createdAt).toLocaleDateString('en-GB');
    var title = '#' + o._id.slice(-6) + ' - ' + date + (isAdmin ? ' - ' + esc(o.customer) : '');

    var status;
    if (isAdmin) {
      // admin can change the status with a dropdown
      status = '<select data-status="' + o._id + '">' + STATUSES.map(function (s) {
        return '<option' + (s === o.status ? ' selected' : '') + '>' + s + '</option>';
      }).join('') + '</select>';
    } else {
      status = '<span class="badge">' + o.status + '</span>';
    }

    var items = o.items.map(function (i) {
      return '<div>' + i.qty + ' x ' + esc(i.name) + '</div>';
    }).join('');

    var deleteBtn = '';
    if (isAdmin || o.status === 'pending') {
      deleteBtn = '<button class="link" data-del="' + o._id + '">' + (isAdmin ? 'Delete order' : 'Cancel order') + '</button>';
    }

    return '<div class="order">' +
      '<header><strong>' + title + '</strong>' + status + '</header>' + items +
      '<div class="total"><span>' + esc(o.address) + ' (' + esc(o.phone) + ')</span><span>' + rs(o.total) + '</span></div>' +
      deleteBtn + '</div>';
  }).join('');
}

$('#btnOrders').onclick = safe(async function () {
  await showOrders();
  $('#ordersDlg').showModal();
});

$('#ordersBody').onclick = safe(async function (e) {
  var id = e.target.dataset.del;
  if (!id) return;
  if (!confirm('Are you sure?')) return;
  await api('orders?id=' + id, 'DELETE');
  await showOrders();
  loadProducts(); // stock goes back up when an order is removed
});

$('#ordersBody').onchange = safe(async function (e) {
  var id = e.target.dataset.status;
  if (id) {
    await api('orders?id=' + id, 'PUT', { status: e.target.value });
    toast('Status updated');
  }
});


/* ---------- admin: manage products ---------- */

function showManageList() {
  $('#manageList').innerHTML = state.products.map(function (p) {
    return '<div class="mrow">' +
      '<div><strong>' + esc(p.name) + '</strong><br><small>' + rs(p.price) + ' - ' + p.stock + ' in stock</small></div>' +
      '<div><button data-edit="' + p._id + '">Edit</button> <button data-rm="' + p._id + '">Delete</button></div>' +
    '</div>';
  }).join('');
}

function resetForm() {
  $('#prodForm').reset();
  $('#prodForm [name=id]').value = '';
  $('#prodSave').textContent = 'Add product';
  $('#prodReset').hidden = true;
}

$('#btnManage').onclick = function () {
  resetForm();
  showManageList();
  $('#manageDlg').showModal();
};

$('#prodReset').onclick = resetForm;

$('#prodForm').onsubmit = safe(async function (e) {
  e.preventDefault();
  var form = Object.fromEntries(new FormData(e.target));
  var id = form.id;

  if (id) {
    await api('products?id=' + id, 'PUT', form);   // edit
    toast('Product updated');
  } else {
    await api('products', 'POST', form);           // add
    toast('Product added');
  }
  resetForm();
  await loadProducts();
  showManageList();
});

$('#manageList').onclick = safe(async function (e) {
  var d = e.target.dataset;

  if (d.edit) {
    // fill the form with the product so it can be edited
    var p = state.products.find(function (x) { return x._id === d.edit; });
    var f = $('#prodForm');
    ['name', 'category', 'price', 'stock', 'color', 'image', 'description'].forEach(function (key) {
      f.elements[key].value = p[key] == null ? '' : p[key];
    });
    f.elements.id.value = p._id;
    $('#prodSave').textContent = 'Save changes';
    $('#prodReset').hidden = false;
    f.scrollIntoView();
  } else if (d.rm) {
    if (!confirm('Delete this product?')) return;
    await api('products?id=' + d.rm, 'DELETE');
    toast('Product deleted');
    await loadProducts();
    showManageList();
  }
});


/* ---------- start ---------- */

document.querySelectorAll('[data-close]').forEach(function (btn) {
  btn.onclick = function () {
    btn.closest('dialog').close();
  };
});

async function init() {
  // if there is a saved token, log the user in again
  try {
    if (localStorage.getItem('hm_token')) {
      var me = await api('auth');
      setUser(me.user);
      state.cart = await api('cart');
      showCartCount();
    }
  } catch (err) {
    localStorage.removeItem('hm_token');
  }

  try {
    await loadProducts();
  } catch (err) {
    $('#grid').innerHTML = '<p class="empty">Could not load products.</p>';
  }
}

init();
