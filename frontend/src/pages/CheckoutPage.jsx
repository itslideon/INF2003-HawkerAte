import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Navigation from '../components/Navigation.jsx'
import Reveal from '../components/Reveal.jsx'
import Button from '../components/Button.jsx'
import OrderConfirmation from '../components/OrderConfirmation.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useMenu } from '../context/MenuContext.jsx'
import { useOrderTracker, requestNotificationPermission } from '../context/OrderTrackerContext.jsx'
import { DEMO_CUSTOMER_ID, payOrder } from '../lib/orderApi.js'
import { useSingleFlight } from '../lib/singleFlight.js'
import {
  PAYMENT_METHODS,
  buildOrderLines,
  paymentMethodLabel,
  saveOrderForUser,
} from '../lib/orderStore.js'


export default function CheckoutPage() {
  const { user } = useAuth()
  const { stall } = useMenu()
  const { basketEntries, subtotal, itemCount, clearBasket } = useCart()
  const navigate = useNavigate()
  const { statuses, queues, trackOrder } = useOrderTracker()
  const [method, setMethod] = useState(null)
  const [placedOrder, setPlacedOrder] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const once = useSingleFlight()
  const placeOrder = () => once(placeOrderNow)
  const placeOrderNow = async () => {
    if (!method || submitting) return
    setSubmitting(true)
    setError(null)

    const result = await payOrder({
      customerId: DEMO_CUSTOMER_ID,
      stallId: stall.stall_id,
      basketEntries,
      method,
    })
    setSubmitting(false)
    if (!result.ok) {
      setError(
        /insufficient/i.test(result.error)
          ? `The demo wallet (customer ${DEMO_CUSTOMER_ID}) doesn't have enough balance for this order. Choose a cheaper dish, or set VITE_DEMO_CUSTOMER_ID in frontend/.env to a customer with a funded wallet.`
          : result.error,
      )
      return
    }

    const { order_id: newOrderId, total_amount: serverTotal, queue } = result.data
    const order = {
      order_id: newOrderId,
      stall_id: stall.stall_id,
      stall_name: stall.name,
      customer_id: user?.customer_id ?? null, // login email: only the key for this device's order history
      paid_by_customer_id: DEMO_CUSTOMER_ID, // the real payer, as the backend knows it
      items: buildOrderLines(newOrderId, basketEntries),
      total_amount: serverTotal,
      method,
      status: 'preparing',
      placed_at: new Date().toISOString(),
    }

    if (user) saveOrderForUser(user.customer_id, order)

    requestNotificationPermission()
    trackOrder(order, queue)
    setPlacedOrder(order)
    clearBasket()
  }

  if (placedOrder) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center bg-cream">
        <Navigation />
        <OrderConfirmation
          order={placedOrder}
          queue={queues[placedOrder.order_id]}
          isReady={statuses[placedOrder.order_id] === 'ready' || statuses[placedOrder.order_id] === 'collected'}
          collected={statuses[placedOrder.order_id] === 'collected'}
          heading="Order placed!"
        />
      </div>
    )
  }

  if (itemCount === 0) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center bg-cream">
        <Navigation />
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-4">
          <h1 className="text-2xl font-extrabold text-ink">Your basket is empty</h1>
          <Button variant="dark" onClick={() => navigate('/', { state: { scrollTo: 'order' } })}>
            Browse the menu
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col items-start bg-cream">
      <Navigation />
      <div className="flex w-full flex-1 flex-col items-start gap-8 px-4 py-8 sm:px-8 lg:flex-row lg:gap-[72px] lg:px-16 lg:py-[54px]">
        <Reveal className="flex w-full flex-col items-start gap-6 lg:w-[430px] lg:shrink-0">
          <div className="flex w-full flex-col items-start gap-3">
            <p className="text-xs font-bold uppercase text-coral-ink">Order summary</p>
            <h1 className="text-[32px] font-extrabold leading-[1.1] text-ink sm:text-[46px] sm:leading-[1.05]">Dine-in at {stall.name}</h1>
            <p className="text-base leading-[1.5] text-muted">
              Enjoy your meal at the hawker centre, no delivery needed. Show your order ID at the counter
              when it's ready.
            </p>
          </div>
          <div className="flex w-full flex-col items-start gap-2 rounded-2xl bg-forest p-5">
            <p className="text-base font-bold text-white">
              {user ? `Signed in as ${user.name}` : 'Demo checkout'}
            </p>
            <p className="text-[13px] leading-[1.5] text-white/73">
              Sign-in isn't connected to payments yet, so every order is paid from the demo wallet (customer{' '}
              {DEMO_CUSTOMER_ID}) whoever is signed in.
            </p>
          </div>
        </Reveal>

        <Reveal delay={150} className="flex w-full flex-1 flex-col items-start gap-4 rounded-3xl bg-surface p-5 sm:p-8">
          <p className="text-2xl font-extrabold text-ink">Your order</p>
          <div className="flex w-full flex-col items-start gap-2.5">
            {basketEntries.map(({ dish, quantity }) => (
              <div key={dish.menu_item_id} className="flex w-full items-start justify-between text-sm text-ink">
                <p>
                  {quantity}× {dish.name}
                </p>
                <p className="font-bold">${(dish.price * quantity).toFixed(2)}</p>
              </div>
            ))}
          </div>
          <div className="h-px w-full bg-border" />
          <div className="flex w-full items-start justify-between">
            <p className="text-base text-ink">Total</p>
            <p className="text-xl font-extrabold text-ink">${subtotal.toFixed(2)}</p>
          </div>
          <fieldset className="flex w-full flex-col items-start gap-2.5">
            <legend className="mb-2.5 text-base font-bold text-ink">Payment method</legend>
            {PAYMENT_METHODS.map((option) => (
              <label
                key={option.value}
                className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-border bg-cream/60 p-4 transition-colors duration-200 hover:border-forest has-[:checked]:border-forest has-[:checked]:bg-lime/30 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest"
              >
                <input
                  type="radio"
                  name="payment-method"
                  value={option.value}
                  checked={method === option.value}
                  onChange={() => setMethod(option.value)}
                  className="mt-1 size-4 accent-forest"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-bold text-ink">{option.label}</span>
                  <span className="text-[13px] leading-[1.4] text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {error && (
            <p role="alert" className="w-full rounded-xl bg-coral/10 p-3 text-sm font-semibold text-coral-ink">
              {error}
            </p>
          )}
          <Button
            variant="dark"
            onClick={placeOrder}
            disabled={!method || submitting}
            className="w-full justify-center"
          >
            {submitting
              ? 'Placing order…'
              : method
                ? `Place order · ${paymentMethodLabel(method)}`
                : 'Choose a payment method'}
          </Button>
        </Reveal>
      </div>
    </div>
  )
}
