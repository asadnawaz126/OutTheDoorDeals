package com.outthedoordeals.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.Data;
import java.util.List;

/**
 * Request to send outreach emails to a list of dealers for a given lead.
 */
@Data
public class DealerOutreachRequest {

    @NotBlank(message = "Lead ID is required")
    private String leadId;

    @NotEmpty(message = "At least one dealer email is required")
    private List<String> dealerEmails;

    @NotBlank(message = "Email subject is required")
    private String subject;

    @NotBlank(message = "Email body is required")
    private String emailBody;

    // Which script stage this is: INITIAL, PUSHBACK, LEVERAGE, CLOSE
    private String scriptStage;
}
