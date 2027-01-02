/**
 * Central catalogue of product analytics events. Add new actions here so names
 * stay consistent and properties stay typed.
 *
 * popup_* + button_clicked are optimized for PostHog funnels alongside legacy
 * semantic events (monitor_modal_*, irctc_book_clicked, etc.).
 */
export type PopupId =
  | "chart_pending"
  | "monitoring_success"
  | "irctc_disclaimer"
  | "gap_leg_monitor"
  | "helpful_feedback";

export type PopupCloseMethod =
  | "backdrop"
  | "x_button"
  | "go_back"
  | "continue_irctc"
  | "got_it"
  | "cancel"
  | "helpful_yes"
  | "helpful_no";

export type HomeButtonId =
  | "search_submit"
  | "search_again"
  | "swap_stations"
  | "book_ticket_card"
  | "chart_pending_reopen"
  | "chart_pending_monitor_tickets"
  | "gap_leg_monitor_open"
  | "gap_monitor_cancel"
  | "gap_monitor_start"
  | "irctc_disclaimer_go_back"
  | "monitoring_success_got_it"
  | "helpful_feedback_yes"
  | "helpful_feedback_no"
  | "helpful_feedback_irctc";

export type AnalyticsEvent =
  | {
      name: "advert_impression";
      properties: {
        link: string;
        page: string;
        format?: "vertical" | "mobile";
        utm_medium?: string;
        utm_source?: string;
        utm_campaign?: string;
        creative_id?: string;
      };
    }
  | {
      name: "advert_clicked";
      properties: {
        link: string;
        page: string;
        format?: "vertical" | "mobile";
        utm_medium?: string;
        utm_source?: string;
        utm_campaign?: string;
        creative_id?: string;
      };
    }
  | {
      name: "blog_route_cta_clicked";
      properties: {
        slug: string;
        cta_type:
          | "inline_card"
          | "sticky_bar"
          | "route_chip"
          | "related_route"
          | "tool_button";
        from?: string;
        to?: string;
        destination_url: string;
      };
    }
  | {
      name: "search_submitted";
      properties: {
        train_number: string;
        from_code: string;
        to_code: string;
        journey_date: string;
      };
    }
  | {
      name: "search_completed";
      properties: {
        success: boolean;
        has_chart_status?: boolean;
        error?: string;
      };
    }
  | {
      name: "best_available_tickets_route_cache_viewed";
      properties: {
        from_code: string;
        to_code: string;
        journey_date: string;
        train_number: string;
        train_name: string | null;
        is_complete: boolean;
        total_fare: number | null;
      };
    }
  | { name: "swap_stations_clicked"; properties: Record<string, never> }
  | {
      name: "train_selected_from_dropdown";
      properties: { train_number: string };
    }
  | {
      name: "monitor_modal_opened";
      properties: { source: "chart_pending" | "gap_leg" };
    }
  | {
      name: "monitor_modal_closed";
      properties: {
        outcome: "cancel" | "success_dismiss" | "backdrop";
        source?: "chart_pending" | "gap_leg" | "monitoring_started";
      };
    }
  | {
      name: "monitor_journey_submitted";
      properties: { success: boolean; error?: string; queued?: boolean };
    }
  | {
      name: "irctc_book_clicked";
      properties: {
        source: "booking_plan" | "helpful_feedback";
      };
    }
  | { name: "irctc_open_login_clicked"; properties: Record<string, never> }
  | { name: "auth_login_submitted"; properties: { success: boolean } }
  | { name: "auth_register_submitted"; properties: { success: boolean } }
  | {
      name: "dashboard_viewed";
      properties: { request_count: number };
    }
  | {
      name: "alert_requested";
      properties: {
        success: boolean;
        source:
          | "shortlink_subscribe"
          | "chart_times_cta"
          | "chart_times_row"
          | "gap_leg_modal"
          | "search_entire_journey"
          | "search_train_card_right"
          | "search_panel"
          | "live_scraper_cockpit"
          | "chart_alert_payment"
          | "v1_page";
        source_page?: string;
        train_number: string;
        train_name?: string;
        from_code: string;
        to_code: string;
        journey_date: string;
        class_code?: string;
        has_email: boolean;
        has_mobile: boolean;
        error?: string;
      };
    }
  | {
      name: "monitoring_alert_requested";
      properties: { success: boolean; train_id_present: boolean };
    }
  | {
      name: "popup_opened";
      properties: {
        popup: PopupId;
        plan_source?: "booking_plan" | "helpful_feedback";
        from_code?: string;
        to_code?: string;
      };
    }
  | {
      name: "popup_closed";
      properties: {
        popup: PopupId;
        method: PopupCloseMethod;
      };
    }
  | {
      name: "button_clicked";
      properties: {
        button_id: HomeButtonId;
        plan_source?: "booking_plan" | "helpful_feedback";
        train_number?: string;
        from_code?: string;
        to_code?: string;
      };
    }
  | {
      name: "result_helpfulness_submitted";
      properties: {
        helpful: boolean;
      };
    }
  | {
      name: "search_from_selected";
      properties: { from_code: string; from_name: string };
    }
  | {
      name: "search_to_selected";
      properties: { to_code: string; to_name: string };
    }
  | {
      name: "search_date_selected";
      properties: { journey_date: string };
    }
  | {
      name: "search_tickets_clicked";
      properties: {
        from_code?: string;
        to_code?: string;
        journey_date?: string;
        selected_classes?: string[];
      };
    }
  | {
      name: "best_train_search_clicked";
      properties: {
        from_code: string;
        to_code: string;
        journey_date: string;
        ac_only: boolean;
        selected_classes?: string[];
        /** Total trains in the search result the user is scanning from. */
        train_count: number;
        /** How many of those we actually sent to the backend to scan (capped). */
        scanned_count: number;
      };
    }
  | {
      name: "alternate_paths_popup_viewed";
      properties: {
        train_number: string;
        from_code: string;
        to_code: string;
        journey_date: string;
        trainStartDate?: string;
        source?: string;
      };
    }
  | {
      name: "alternate_paths_popup_loaded";
      properties: {
        train_number: string;
        from_code: string;
        to_code: string;
        journey_date: string;
        success: boolean;
        trainStartDate?: string;
        /** Whether the full journey was covered by confirmed segments. */
        is_complete?: boolean;
        leg_count?: number;
        total_fare?: number | null;
        /** The available tickets/segments shown in the popup. */
        tickets?: Array<{
          from: string;
          to: string;
          kind: "confirmed" | "check_realtime";
          travel_class: string | null;
          availability: string | null;
          fare: number | null;
        }>;
      };
    }
  | {
      name: "alternate_paths_irctc_clicked";
      properties: {
        train_number: string;
        from_code: string;
        to_code: string;
        class_code: string;
        trainStartDate?: string;
        source?: string;
      };
    }
  | {
      name: "chart_time_load_failed_booking_popup";
      properties: {
        trainNumber: string;
        legFrom: string;
        journeyDate: string;
      };
    }
  | {
      name: "station_suggestion_failed";
      properties: { error: string; query: string; field: "from" | "to" };
    }
  | {
      name: "chart_times_search_submitted";
      properties: { train_number: string; journey_date: string };
    }
  | {
      name: "chart_times_train_selected";
      properties: { train_number: string };
    }
  | {
      name: "chart_alert_opened";
      properties: {
        source: "page" | "row" | "search_train_card_right" | "search_panel";
        train_number: string;
        station_code?: string;
        from_code?: string;
        to_code?: string;
        journey_date?: string;
        variant?: "control" | "paid";
      };
    }
  | {
      name: "chart_alert_payment_started";
      properties: {
        source: "page" | "row" | "search_panel";
        train_number: string;
        from_code: string;
        to_code: string;
        journey_date: string;
        class_code: string;
        price: number;
        has_email: boolean;
        has_mobile: boolean;
      };
    }
  | {
      name: "chart_alert_payment_complete";
      properties: {
        revenue: number;
        amount?: number;
        currency?: string;
        product?: string;
        train_number?: string;
        train_name?: string;
        from_code?: string;
        to_code?: string;
        journey_date?: string;
        class_code?: string;
        source?: "page" | "row" | "search_panel";
        payment_ref?: string;
      };
    }
  | {
      name: "chart_alert_payment_modal_opened";
      properties: {
        source: "page" | "row" | "search_panel";
        train_number: string;
      };
    }
  | {
      name: "chart_alert_payment_link_failed";
      properties: {
        source: "page" | "row" | "search_panel";
        train_number: string;
        error: string;
      };
    }
  | {
      name: "chart_alert_payment_failed";
      properties: {
        place: "modal" | "page";
        train_number?: string;
      };
    }
  | {
      name: "chart_alert_payment_newtab_opened";
      properties: { place: "modal" };
    }
  // PNR feature (prefix: search_pnr_*)
  | { name: "search_pnr_feature_clicked"; properties: Record<string, never> }
  | {
      name: "search_pnr_status_checked";
      properties: { success: boolean; error?: string; pnr_number?: string };
    }
  // Seat status / coach map feature (prefix: seat_status_*)
  | { name: "seat_status_feature_clicked"; properties: Record<string, never> }
  | {
      name: "seat_status_checked";
      properties: {
        success: boolean;
        train_number?: string;
        coach?: string;
        error?: string;
      };
    }
  // Auto-search / Experiment A events
  | {
      name: "experiment_a_tickets_loaded";
      properties: {
        train_number: string;
        train_name?: string | null;
        from_code?: string;
        to_code?: string;
        journey_date?: string;
        ticket_count?: number;
        is_complete?: boolean;
      };
    }
  | {
      name: "ticket_details_cta_clicked";
      properties: {
        train_number: string;
        train_name?: string | null;
        from_code?: string;
        to_code?: string;
        journey_date?: string;
        ticket_count?: number;
        is_complete?: boolean;
      };
    }
  | {
      name: "find_ticket_cta_clicked";
      properties: {
        source: string;
        train_number: string;
        train_name?: string | null;
        class?: string;
        class_code?: string;
        date?: string;
        journey_date?: string;
        from_code?: string;
        to_code?: string;
      };
    }
  // Train Search V2 (Skyscanner Experience) events
  | {
      name: "train_search_v2_viewed";
      properties: {
        from_code: string;
        to_code: string;
        journey_date: string;
        total_trains: number;
        direct_available_count: number;
        waitlisted_count: number;
      };
    }
  | {
      name: "train_search_v2_auto_scan_started";
      properties: {
        train_numbers: string[];
        from_code: string;
        to_code: string;
        journey_date: string;
        total_trains?: number;
      };
    }
  | {
      name: "train_search_v2_tickets_found";
      properties: {
        train_number: string;
        train_name?: string | null;
        from_code: string;
        to_code: string;
        journey_date: string;
        ticket_count: number;
        is_complete: boolean;
        lowest_fare?: number | null;
      };
    }
  | {
      name: "train_search_v2_card_clicked";
      properties: {
        train_number: string;
        train_name?: string | null;
        from_code: string;
        to_code: string;
        journey_date: string;
        is_direct_available: boolean;
        ticket_count?: number;
        has_alternate_result: boolean;
      };
    }
  | {
      name: "train_search_v2_scan_cancel_confirmed";
      properties: {
        cancelled_scans: number;
      };
    }
  // Tatkal Planner & Alert events
  | {
      name: "tatkal_planner_viewed";
      properties: {
        journey_date?: string;
        class_category?: "AC" | "NON_AC";
      };
    }
  | {
      name: "tatkal_alert_requested";
      properties: {
        success: boolean;
        category: "AC" | "NON_AC";
        source:
          | "tatkal_planner"
          | "tatkal_planner_inline"
          | "tatkal_planner_modal"
          | "tatkal_banner";
        journey_date: string;
        tatkal_date: string;
        tatkal_time: string;
        train_number?: string;
        train_name?: string;
        has_email: boolean;
        has_mobile: boolean;
        origin_offset_days: number;
        error?: string;
      };
    }
  | {
      name: "tatkal_alert_chime_toggled";
      properties: { enabled: boolean };
    }
  // Admin unsubscribe events
  | {
      name: "admin_unsubscribe_added";
      properties: {
        channel: "email" | "whatsapp";
        recipient: string;
      };
    }
  | {
      name: "admin_unsubscribe_removed";
      properties: {
        channel: "email" | "whatsapp";
        recipient: string;
      };
    }
  | {
      name: "admin_refund_status_changed";
      properties: {
        status: "RESOLVED" | "REJECTED";
      };
    }
  | {
      name: "refund_request_submitted";
      properties: {
        kind?: "chart_alert" | "search_credits";
        train_number?: string;
        journey_date?: string;
        has_txn_id?: boolean;
        has_email?: boolean;
        has_phone?: boolean;
        duplicate: boolean;
        auto_refunded: boolean;
        amount?: number;
      };
    }
  // Public unsubscribe page events
  | {
      name: "notification_unsubscribe_link_requested";
      properties: Record<string, never>;
    }
  | {
      name: "notification_unsubscribe_completed";
      properties: { channel: "email" | "whatsapp" };
    }
  | {
      name: "notification_resubscribe_completed";
      properties: { channel: "email" | "whatsapp" };
    }
  // Split ticket assisted booking events
  | {
      name: "connecting_train_search_tickets_clicked";
      properties: {
        journey_id: string;
        train1: string;
        train2: string;
        hub: string;
        selected_class: string;
      };
    }
  | {
      name: "connecting_train_book_now_clicked";
      properties: {
        journey_id: string;
        train1: string;
        train2: string;
        total_fare: number;
        selected_class: string;
        is_both_confirmed: boolean;
      };
    }
  | {
      name: "split_booking_book_now_clicked";
      properties: {
        train_number: string;
        train_name?: string;
        journey_date: string;
        total_fare: number;
        leg_count: number;
      };
    }
  | {
      name: "split_booking_class_selected";
      properties: {
        train_number: string;
        leg_index: number;
        from_code: string;
        to_code: string;
        travel_class: string;
        fare: number | null;
      };
    }
  | {
      name: "split_booking_modal_opened";
      properties: {
        train_number: string;
        train_name?: string;
        journey_date: string;
        from_code: string;
        to_code: string;
        travel_class: string;
        total_fare: number;
        leg_count: number;
      };
    }
  | {
      name: "split_booking_modal_closed";
      properties: {
        train_number: string;
        step: "passenger_details" | "payment" | "booking_in_progress";
      };
    }
  | {
      name: "split_booking_passenger_added";
      properties: {
        train_number: string;
        passenger_count: number;
      };
    }
  | {
      name: "split_booking_passenger_removed";
      properties: {
        train_number: string;
        passenger_count: number;
      };
    }
  | {
      name: "split_booking_intent_failed";
      properties: {
        train_number: string;
        error: string;
      };
    }
  | {
      name: "split_booking_payment_initiated";
      properties: {
        bookingRef: string;
        amount: number;
        service_fee: number;
        total_fare: number;
      };
    }
  | {
      name: "split_booking_details_submitted";
      properties: {
        train_number: string;
        passenger_count: number;
        total_fare: number;
      };
    }
  | {
      name: "split_booking_payment_confirmed";
      properties: {
        bookingRef: string;
        amount: number;
      };
    }
  | {
      name: "split_booking_confirmed";
      properties: {
        bookingRef: string;
        train_number: string;
        leg_count: number;
      };
    }
  | {
      name: "split_booking_failed";
      properties: {
        bookingRef: string;
        train_number: string;
        error?: string;
      };
    }
  | {
      name: "split_booking_simulation_triggered";
      properties: {
        bookingRef: string;
      };
    }
  | {
      name: "split_booking_admin_bypass_triggered";
      properties: {
        bookingRef: string;
        train_number: string;
      };
    }
  | {
      name: "split_booking_cancellation_looked_up";
      properties: {
        booking_ref: string;
        train_number: string;
        has_existing: boolean;
      };
    }
  | {
      name: "split_booking_cancellation_submitted";
      properties: {
        booking_ref: string;
        train_number: string;
      };
    }
  | {
      name: "split_booking_leg_skipped";
      properties: {
        train_number: string;
        leg_index: number;
        from_code: string;
        to_code: string;
      };
    }
  | {
      name: "split_booking_support_chat_opened";
      properties: {
        bookingRef?: string;
        train_number: string;
      };
    }
  // Search credits & paywall funnel (prefix: search_credits_*)
  | {
      name: "search_credits_paywall_viewed";
      properties: {
        source?: string;
        train_number?: string;
        free_used: number;
        free_remaining: number;
        paid_balance: number;
        authenticated: boolean;
        amount?: number;
        credits?: number;
        pricing_variant?: string | null;
        paywall_variant?: string | null;
      };
    }
  | {
      name: "search_credits_exit_offer_viewed";
      properties: {
        source?: string;
        train_number?: string;
        original_amount: number;
        discounted_amount: number;
        discount_percent: number;
        credits: number;
        authenticated: boolean;
        pricing_variant?: string | null;
      };
    }
  | {
      name: "search_credits_exit_offer_dismissed";
      properties: {
        source?: string;
        original_amount: number;
        discounted_amount: number;
        discount_percent: number;
        credits: number;
        authenticated: boolean;
        pricing_variant?: string | null;
      };
    }
  | {
      name: "search_credits_login_clicked";
      properties: {
        source?: string;
        return_to: string;
      };
    }
  | {
      name: "search_credits_checkout_started";
      properties: {
        amount: number;
        credits: number;
        has_email: boolean;
        has_mobile: boolean;
        authenticated: boolean;
        pricing_variant?: string | null;
        paywall_variant?: string | null;
        /** True when wallet Claim CTA skipped the pack form. */
        auto_started?: boolean;
        /** True when started from the 20% off paywall exit-offer popup. */
        exit_offer?: boolean;
        discount_percent?: number;
        original_amount?: number;
      };
    }
  | {
      name: "search_credits_checkout_completed";
      properties: {
        /** Prefer server grant events; kept for typed catalogues / legacy. */
        revenue: number;
        $revenue?: number;
        amount?: number;
        currency?: string;
        purchase_ref: string;
        credits: number;
        verification_source: string;
        bonus_credits?: number;
        bonus_reason?: string | null;
        product?: string;
      };
    }
  | {
      name: "search_credits_quota_exhausted";
      properties: {
        source?: string;
        authenticated: boolean;
        free_remaining: number;
        paid_balance: number;
      };
    }
  | {
      name: "flight_cheapest_banner_shown";
      properties: FlightOfferAnalyticsProperties;
    }
  | {
      name: "flight_cheapest_banner_book_clicked";
      properties: FlightOfferAnalyticsProperties;
    }
  | {
      name: "flight_callback_requested";
      properties: FlightOfferAnalyticsProperties & { success: boolean };
    };

export type FlightOfferAnalyticsProperties = {
  from_iata: string;
  to_iata: string;
  travel_date: string;
  fare: number;
  carrier: string;
  flight_numbers: string[];
  stops?: number;
};

export type AnalyticsEventName = AnalyticsEvent["name"];
