package com.chulho.restaurant.controller;

import com.chulho.restaurant.entity.MenuItem;
import com.chulho.restaurant.service.MenuItemService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/menu-items")
@RequiredArgsConstructor
public class MenuItemController {

    private final MenuItemService menuItemService;

    static boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
    }

    /** Staff only ever see active items; includeInactive=true is honoured for admins only. */
    @GetMapping
    public List<MenuItem> getAll(@RequestParam(required = false) Long categoryId,
                                 @RequestParam(defaultValue = "false") boolean includeInactive,
                                 Authentication auth) {
        boolean all = includeInactive && isAdmin(auth);
        if (categoryId != null) {
            return menuItemService.getByCategory(categoryId, all);
        }
        return menuItemService.getAll(all);
    }

    @GetMapping("/{id}")
    public MenuItem getById(@PathVariable Long id) {
        return menuItemService.getById(id);
    }

    @PostMapping
    public ResponseEntity<MenuItem> create(@Valid @RequestBody MenuItem item, @RequestParam Long categoryId) {
        return ResponseEntity.status(HttpStatus.CREATED).body(menuItemService.create(item, categoryId));
    }

    @PutMapping("/{id}")
    public MenuItem update(@PathVariable Long id, @Valid @RequestBody MenuItem item,
                           @RequestParam(required = false) Long categoryId) {
        return menuItemService.update(id, item, categoryId);
    }

    @PatchMapping("/{id}/availability")
    public MenuItem setAvailability(@PathVariable Long id, @RequestParam boolean available) {
        return menuItemService.setAvailability(id, available);
    }

    @PostMapping(value = "/{id}/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public MenuItem uploadImage(@PathVariable Long id, @RequestParam("file") MultipartFile file) {
        return menuItemService.setImage(id, file);
    }

    @DeleteMapping("/{id}")
    public Map<String, String> delete(@PathVariable Long id) {
        return Map.of("result", menuItemService.delete(id));
    }
}
