import { useEffect, useState } from 'react'
import { getStallRating } from '../lib/reviewsApi.js'

// Average from GET /stalls/:id/reviews. Hidden while loading or if Mongo is down.
export default function StallRating({ stallId, className = '' }) {
  const [rating, setRating] = useState(undefined) // undefined = loading, null = unavailable

  useEffect(() => {
    let cancelled = false
    setRating(undefined)
    getStallRating(stallId).then((result) => {
      if (!cancelled) setRating(result)
    })
    return () => {
      cancelled = true
    }
  }, [stallId])

  if (!rating) return null // loading or no backend yet, say nothing rather than guess
  if (rating.count === 0) return null // no reviews yet: the API sends average 0, which is not a real 0.0 rating

  return (
    <span className={className}>
      ★ {rating.average.toFixed(1)}
      {rating.count > 0 ? ` (${rating.count})` : ''}
    </span>
  )
}
