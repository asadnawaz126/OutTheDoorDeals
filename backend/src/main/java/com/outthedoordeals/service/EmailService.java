package com.outthedoordeals.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Sends dealer outreach emails via Gmail SMTP.
 *
 * The email appears to come from the customer's Gmail account configured
 * in application.properties. For production you'd want to set up a
 * dedicated outreach email address (e.g. deals@yourdomain.com via Resend).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class EmailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username}")
    private String fromEmail;

    /**
     * Sends a single email to one dealer.
     * Returns true if successful, false if failed.
     */
    public boolean sendDealerEmail(String toEmail, String subject, String body) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject(subject);
            message.setText(body);

            mailSender.send(message);
            log.info("Email sent successfully to dealer: {}", toEmail);
            return true;
        } catch (Exception e) {
            log.error("Failed to send email to dealer {}: {}", toEmail, e.getMessage());
            return false;
        }
    }

    /**
     * Blasts the initial outreach email to a list of dealers.
     * Returns a list of emails that failed (empty = all succeeded).
     */
    public List<String> sendBulkDealerOutreach(List<String> dealerEmails,
                                                String subject,
                                                String emailBody) {
        List<String> failed = new ArrayList<>();

        for (String email : dealerEmails) {
            boolean sent = sendDealerEmail(email, subject, emailBody);
            if (!sent) {
                failed.add(email);
            }

            // Small delay between sends to avoid Gmail rate limiting
            try {
                Thread.sleep(500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }

        log.info("Bulk outreach complete. Sent: {}, Failed: {}",
                dealerEmails.size() - failed.size(), failed.size());
        return failed;
    }
}
