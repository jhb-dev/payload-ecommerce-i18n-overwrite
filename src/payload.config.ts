import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { ecommercePlugin, USD } from '@payloadcms/plugin-ecommerce'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// User-supplied override for one key in the plugin-ecommerce namespace.
// Expected: this should win and `cart` should resolve to "MEIN KORB".
// Actual: the plugin overwrites the entire `plugin-ecommerce` namespace
// with its defaults after merging, so this override is silently lost
// and the German default ("Warenkorb") wins.
const userI18n = {
  translations: {
    de: {
      'plugin-ecommerce': {
        cart: 'MEIN KORB (user override)',
      },
    },
  },
}

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: mongooseAdapter({
    url: process.env.DATABASE_URI || '',
  }),
  sharp,
  i18n: userI18n,
  onInit: async (payload) => {
    const resolved = (payload.config.i18n as any)?.translations?.de?.['plugin-ecommerce']?.cart
    payload.logger.info(`[i18n-repro] de.plugin-ecommerce.cart resolved to: ${JSON.stringify(resolved)}`)
    payload.logger.info(`[i18n-repro] expected: "MEIN KORB (user override)"`)
    if (resolved !== 'MEIN KORB (user override)') {
      payload.logger.error(
        `[i18n-repro] BUG REPRODUCED — user i18n override for plugin-ecommerce was overwritten by plugin defaults`,
      )
    }
  },
  plugins: [
    ecommercePlugin({
      access: {
        adminOnlyFieldAccess: ({ req }) => Boolean(req.user),
        adminOrPublishedStatus: ({ req }) => {
          if (req.user) return true
          return { _status: { equals: 'published' } }
        },
        customerOnlyFieldAccess: ({ req }) => Boolean(req.user),
        isAdmin: ({ req }) => Boolean(req.user),
        isAuthenticated: ({ req }) => Boolean(req.user),
        isCustomer: ({ req }) => Boolean(req.user),
        isDocumentOwner: ({ req }) => {
          if (req.user) return { customer: { equals: req.user.id } }
          return false
        },
      },
      customers: { slug: 'users' },
      currencies: {
        supportedCurrencies: [USD],
        defaultCurrency: 'USD',
      },
      products: true,
      transactions: true,
      carts: true,
      orders: true,
      addresses: true,
    }),
  ],
})
