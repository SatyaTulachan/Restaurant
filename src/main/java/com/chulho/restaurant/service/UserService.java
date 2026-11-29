package com.chulho.restaurant.service;

import com.chulho.restaurant.dto.Dtos.*;
import com.chulho.restaurant.entity.AppUser;
import com.chulho.restaurant.entity.Role;
import com.chulho.restaurant.exception.BusinessException;
import com.chulho.restaurant.exception.ResourceNotFoundException;
import com.chulho.restaurant.repository.UserRepository;
import com.chulho.restaurant.util.CurrentUser;
import com.chulho.restaurant.util.Time;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public List<UserResponse> list() {
        return userRepository.findAll().stream().map(UserResponse::of).toList();
    }

    @Transactional
    public UserResponse create(CreateUserRequest req) {
        if (userRepository.existsByUsernameIgnoreCase(req.username())) {
            throw BusinessException.conflict("Username '" + req.username() + "' is already taken");
        }
        AppUser u = new AppUser();
        u.setUsername(req.username().trim());
        u.setPasswordHash(passwordEncoder.encode(req.password()));
        u.setFullName(req.fullName().trim());
        u.setRole(req.role());
        u.setActive(true);
        u.setCreatedAt(Time.now());
        return UserResponse.of(userRepository.save(u));
    }

    @Transactional
    public UserResponse update(Long id, UpdateUserRequest req) {
        AppUser u = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + id));
        boolean self = u.getUsername().equalsIgnoreCase(CurrentUser.name());
        boolean losesAdmin = u.getRole() == Role.ADMIN && Boolean.TRUE.equals(u.getActive())
                && (req.role() != Role.ADMIN || !req.active());
        if (losesAdmin && (self || userRepository.countByRoleAndActiveTrue(Role.ADMIN) <= 1)) {
            throw BusinessException.conflict(self
                    ? "You can't demote or deactivate your own admin account"
                    : "There must be at least one active admin");
        }
        u.setFullName(req.fullName().trim());
        u.setRole(req.role());
        u.setActive(req.active());
        if (req.newPassword() != null && !req.newPassword().isBlank()) {
            u.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        }
        return UserResponse.of(userRepository.save(u));
    }

    @Transactional
    public void changeOwnPassword(String username, ChangePasswordRequest req) {
        AppUser u = userRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!passwordEncoder.matches(req.currentPassword(), u.getPasswordHash())) {
            throw BusinessException.badRequest("Current password is incorrect");
        }
        u.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepository.save(u);
    }
}
