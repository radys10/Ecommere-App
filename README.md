# HM: ecommerce store

A small online shop for handmade goods. Plain HTML/CSS/JS frontend, Node serverless API on Vercel, MongoDB Atlas database.

**Features:** sign up / login (bcrypt + JWT) · browse, search, filter products · cart · checkout saves order to MongoDB · stock updates automatically · admin panel to add/edit/delete products and manage orders.

**CRUD:** Products (admin create/read/update/delete) · Cart (add/read/change qty/remove) · Orders (place/read/update status/cancel).

## Run it
1. `npm install`
2. Copy `.env.example` to `.env` and fill in values
3. `npm run seed` to load sample products from `db/products.json`
4. `npx vercel dev`

The account whose email matches `ADMIN_EMAIL` becomes the shop admin when it signs up.

## Product photos
The pictures in `public/images/` are free photos from Unsplash (Unsplash License). The admin panel also lets you paste any image link to replace a product picture.
